import { Airframe, MIG29, MIG31 } from './airframe';
import { BURDEN, JETS, heft } from './burden';
import { DUEL, type Ally, type Fighter, type Sides } from './duel';
import { type Bomber, ESCORT, Escort, type Job, flat } from './escort';
import { fighterAttitude } from './fighter';
import type { Flight } from './flight';
import { IDENTITY, Identity, type Side } from './identity';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, len, norm, qmul, v3 } from './math';
import { FIELD } from './terrain';
import type { Hit } from './weapons';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

export const DEFECTION = {
  /** The defector: how far away he starts, metres of height and a second, and how near home the airfield's own defences cover him. */
  start: 150000, height: 3400, speed: 205, hurt: 175, safe: 14000,
  /** Interceptors in the first and in the second group. */
  early: { cadet: 1, pilot: 2, veteran: 2 } as Record<Level, number>, later: { cadet: 1, pilot: 2, veteran: 3 } as Record<Level, number>,
  /** Seconds you have beside him before the first group turns up, and how near home he is when it comes anyway, also if nobody has found him. */
  calm: 45, first: 60000,
  /** The same for the second group: seconds after the first one is beaten, and how near home. */
  pause: 35, second: 38000,
  /** Where they turn up, seen from him: metres to the side and ahead, how far apart, how much higher, and how far from you at least. */
  flank: { side: 23000, ahead: 5000, gap: 5000, above: 1200, clear: 14000 },
  /** The MiG-29s. They have little fuel, so they travel without afterburner, on this much throttle, and light it only within `fight` metres of a fighter or to get away from a missile.
   * `drag`: square metres for pylons and rails, which keeps them no faster than a loaded Gripen. `turn`: the first of a group goes for you when you are this near and it knows of you. */
  mig: { dry: 0.61, fight: 5000, drag: 0.3, turn: 22000,
    /** Their jammer: the share of the usual range from which a radar missile locks, until their electrics are hit. */ jammer: { cadet: 0.5, pilot: 0.3, veteran: 0.27 } as Record<Level, number>,
    /** The hardest they turn in G, and how well decoys work for them: they are light and nimble. */ pull: { cadet: 6, pilot: 7.6, veteran: 8.5 } as Record<Level, number>, flare: { cadet: 0.4, pilot: 0.65, veteran: 0.75 } as Record<Level, number> },
  /** They wait this far from home, where nobody sees them. */ hidden: 170000, /** How near home he is when ground control hears that they are taking off. */ heard: 108000,
  /** He rocks his wings while you are this near and nobody knows him yet: how far, and how fast. */
  rock: { near: 12000, lean: 0.55, rate: 2.4 },
  /** Landing: where the final approach begins and where the wheels touch, along the runway, and metres a second on final, on the ground and in turns. */
  gate: -8500, touch: -1000, final: 86, taxi: 16, bend: 7,
  /** Off the runway and along the southern taxiway, clear of everybody. */
  way: [{ x: 0, z: 1150 }, { x: 140, z: 1150 }],
  /** Height of his middle above the ground on his wheels. */ stand: 2.65,
};
const D = DEFECTION;

export const DEFECTOR: Job = {
  ...ESCORT, start: D.start, safe: D.safe, height: D.height, speed: D.speed, hurt: D.hurt, turn: 0.045,
  first: D.hidden, second: D.hidden, gap: 0, early: D.early, later: D.later,
  // Built of steel and very large, so it takes more than a bomber does.
  round: 0.05, burst: 1, shock: [0.1, 0.32], flares: 0.65, fire: 12, burns: 0.35,
  planes: 1, plan: MIG31, kind: 'mig31', reach: 7, near: 6, body: 13, boom: 28, stubborn: true, cargo: false, at: 0, descent: Infinity,
  place(roll) {
    const way = 66 + roll() * 22;
    return { goal: v3(0, D.height, 0), base: flat(way, D.start, D.height), first: way, second: way };
  },
  voice: 'GUEST', label: 'GUEST', name: () => 'GUEST', who: () => 'The defector',
  words: {
    them: 'the defector', Them: 'Defector', one: 'the defector', launched: '', away: '', safe: 'I see the runway. Thank you, thank you', limping: 'can see the runway',
    failing: 'is badly hit and slower now. Stay with him', goingOn: 'is badly hit and slower now. Stay with him', down: 'is down. He ejected and has a good parachute. A helicopter is on its way to him',
    lost: ['The defector was shot down'], never: '', waiting: () => '', leg: () => '', home: '', join: '',
    stop: 'No! No! It is me!', flares: 'It followed my flares',
  },
};
const SIDES: Sides = { foe: 'MIG-29', friend: 'GUEST', type: 'MiG-29', a: 'a MiG-29', hostile: 'a Russian MiG-29. It is after him', mine: 'the defector', leave: 'no missiles, and he rocks his wings. That is our guest', one: 'our guest' };
type Stage = 'run' | 'join' | 'final' | 'roll' | 'taxi' | 'parked';

/**
 * A Russian pilot wants to bring his MiG-31 to your airfield. Find him, make sure that it is him, and fly beside him. Then MiG-29s come from a base near the
 * border to stop him, in two groups. They are short-range fighters with heat seekers and a cannon only. With them beaten you bring him home, where he lands. The crisis is invented.
 */
export class Defection extends Escort {
  stage: Stage = 'run';
  /** When you found out which one he is. */
  metAt = 0;
  /** It was you who shot him down. */
  mine = false;
  private readonly guest: Bomber & Ally;
  /** When the first group was beaten. */
  private beatenAt = 0;
  /** Ground control has warned you of them. */
  private warned = false;
  private leg = 0;
  private heading = 0;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot') {
    super(seed, load, level, DEFECTOR);
    this.skill = { ...this.skill, pull: D.mig.pull[level], flare: D.mig.flare[level] };
    // He is one of the contacts, and like all of them nobody knows who he is.
    this.guest = Object.assign(this.bombers[0], { mute: true, doom: Infinity, gone: '' as const });
    this.ally.mute = true;
    this.known.forEach((_, i) => { this.known[i] = new Identity(); });
    for (const b of this.fighters) { b.frame = new Airframe(MIG29); b.fuel = JETS.mig29.fuel; b.faint = D.mig.jammer[level]; }
    // He is the only contact until the others turn up, and nobody has to ask what those want.
    for (const b of this.fighters) this.known[b.id].side = 'hostile';
    this.selected = this.mate;
    this.refresh(Infinity);
  }

  protected get sides() { return SIDES; }
  get flies() { return 'redmig29' as const; }
  /** Radar reads a MiG-31, but not who sits in it. */
  protected get alike() { return true; }
  protected heft(b: Fighter) { const k = BURDEN.russian; return heft({ kg: k.kg * b.missiles, area: k.area * b.missiles + D.mig.drag }, 'mig29', b.fuel); }
  protected power(b: Fighter, prey: Flight, d: number) { return b.plan === 'dodge' || b.plan === 'run' || b.plan === 'break' || d < D.mig.fight && !this.bomberOf(prey) ? 1 : D.mig.dry; }
  /** Of those that come together the first one keeps you busy, while the others go for him. */
  private sweeps(b: Fighter) { return b.id === 0 && this.ahead > 1 || b.id === this.ahead && this.fighters.length - this.ahead > 1; }
  protected prey(b: Fighter, s: Flight): Flight {
    const own = super.prey(b, s), d = len(sub(s.pos, b.pos));
    return this.bomberOf(own) && this.sweeps(b) && d < D.mig.turn && !this.sheltered(s) && this.aware(b, s, d) ? s : own;
  }
  get recognised() { return this.sideOf(this.mate) === 'friend'; }
  /** He is on the ground and has left the runway. */
  get parked() { return this.stage === 'parked'; }
  get onWheels() { return this.stage === 'final' || this.stage === 'roll' || this.stage === 'taxi' || this.stage === 'parked'; }

  /** Rolling on the ground, where the nose no longer follows from the speed. */
  private get wheeling() { return this.stage === 'roll' || this.stage === 'taxi' || this.stage === 'parked'; }

  // The defector

  protected homeward(dt: number) {
    const b = this.bombers[0];
    if (!b || b.state === 'lost' || this.stage === 'parked' || !this.burn(b, dt)) return;
    const { x, z } = b.pos, floor = FIELD.elevation + D.stand;
    if (this.stage === 'run') {
      // Down in good time, or he would arrive far too high to land.
      this.cruise(b, v3(0, Math.min(D.height, FIELD.elevation + 450 + Math.hypot(x, z) * 0.043), 0), dt);
      if (Math.hypot(x, z) < D.safe) this.covered(b);
    } else if (this.stage === 'join') {
      this.cruise(b, v3(0, this.slope(D.gate), D.gate), dt, 125, 0.085);
      if (Math.hypot(x, z - D.gate) < 1700) this.stage = 'final';
    } else if (this.stage === 'final') {
      // Towards a point ahead on the centre line, and down a slope of three degrees.
      const y = b.pos.y, sink = b.vel.y;
      this.cruise(b, v3(0, y, z + 1500), dt, D.final, 0.1);
      const want = this.slope(b.pos.z), down = want > floor + 0.1 ? clamp((want - y) * 0.4 - Math.tan(3 * Math.PI / 180) * D.final, -14, 5) : -1;
      // The last metres are flown gently.
      b.vel.y = sink + clamp((y < floor + 14 ? Math.max(down, -2) : down) - sink, -6 * dt, 6 * dt);
      b.pos.y = Math.max(floor, y + b.vel.y * dt);
      if (b.pos.y <= floor + 0.02) { this.stage = 'roll'; this.heading = Math.atan2(b.vel.x, -b.vel.z); this.log.push('The defector landed'); this.say('Wheels are down. I am down!', true); }
    } else this.drive(b, dt, floor);
    this.mirror(b);
    this.stream('bomber0', b.frame, b.pos, b.body.att, dt);
  }
  /** Height of the way down to the runway. */
  private slope(z: number) { return FIELD.elevation + D.stand + Math.max(0, D.touch - z) * Math.tan(3 * Math.PI / 180); }
  private covered(b: Bomber) {
    this.stage = 'join';
    b.state = 'safe';
    // What still burns goes out: from here he gets down.
    b.doomed = false;
    this.log.push('The defector is under the cover of your airfield');
    this.say(DEFECTOR.words.safe, true);
  }
  /** On the ground: brake, roll to the turn-off, and leave the runway. */
  private drive(b: Bomber, dt: number, floor: number) {
    const to = D.way[this.leg], dx = to.x - b.pos.x, dz = to.z - b.pos.z, d = Math.hypot(dx, dz), last = this.leg === D.way.length - 1, v = len(b.vel);
    if (this.stage === 'roll' && v <= D.taxi) this.stage = 'taxi';
    if (d < (last ? 1.5 : 9)) { if (last) { b.vel = v3(); this.stage = 'parked'; this.say('Engines are off. Good evening, Finland'); return; } this.leg++; }
    const off = Math.atan2(Math.sin(Math.atan2(dx, -dz) - this.heading), Math.cos(Math.atan2(dx, -dz) - this.heading));
    this.heading += clamp(off, -0.4 * dt, 0.4 * dt);
    const want = Math.min(this.stage === 'roll' ? 0 : D.taxi, Math.sqrt(Math.max(0.6, (last ? d : d - 8) * 2) + (last ? 0 : D.bend ** 2)), Math.abs(off) > 0.1 ? D.bend : Infinity), now = v + clamp(want - v, -2.6 * dt, 1.2 * dt);
    b.vel = v3(Math.sin(this.heading) * now, 0, -Math.cos(this.heading) * now);
    b.pos = v3(b.pos.x + b.vel.x * dt, floor, b.pos.z + b.vel.z * dt);
    b.bank = 0;
  }
  /** He rocks his wings when you come near, so that you know him. On final the nose is a little up. */
  protected mirror(b: Bomber) {
    const s = this.at, r = D.rock, rocks = this.stage === 'run' && !!s && !s.onGround && !this.recognised && len(sub(s.pos, b.pos)) < r.near;
    const att = this.wheeling ? fighterAttitude({ ...b, vel: v3(Math.sin(this.heading), 0, -Math.cos(this.heading)), bank: 0 }) : fighterAttitude(rocks ? { ...b, bank: b.bank + Math.sin(this.time * r.rate) * r.lean } : b);
    const up = this.stage === 'final' ? 0.14 * clamp((400 - b.pos.y + FIELD.elevation) / 200, 0, 1) : 0;
    Object.assign(b.body, { pos: { ...b.pos }, vel: { ...b.vel }, att: up ? qmul(att, { x: Math.sin(up / 2), y: 0, z: 0, w: Math.cos(up / 2) }) : att, onGround: false });
  }

  // Who is who

  protected contact(i: number): Fighter | Ally | null { const b = this.fighters[i]; return i === this.mate ? this.guest ?? null : b && this.shows(b) ? b : null; }
  /** He is a contact already, so he does not come a second time after them. */
  protected alive() { return super.alive().slice(0, this.known.length); }
  protected nameOf(i: number) { return this.sideOf(i) === 'unknown' && this.known[i]?.typed ? 'MIG-31' : super.nameOf(i); }
  protected settle(i: number, side: Side, news: string) {
    if (this.sideOf(i) !== 'unknown') return;
    super.settle(i, side, news);
    if (side === 'friend') this.meet();
  }
  private meet() {
    this.metAt = this.time;
    this.log.push('Recognised the defector');
    if (this.stage === 'run') this.say('Yes, it is me! I have no missiles. Please, stay beside me', true);
  }
  protected doubt(s: Flight) {
    if (this.recognised) return '';
    const cam = (this.weapons.load.pod ? IDENTITY.pod : IDENTITY.camera) / 1000;
    return len(sub(this.guest.pos, s.pos)) < cam * 1000 ? 'Is it him? He carries no missiles and rocks his wings. Keep the camera on him' : `Radar can only read the type. Look at him with the camera from ${cam} km, or with your eyes`;
  }

  /** Interceptors that are in the air and have not given up. */
  get coming() { return this.fighters.filter(b => this.awake.has(b.id) && !b.gone && b.plan !== 'leave'); }
  /** Groups still to come. */
  get waiting() { return (this.awake.has(0) ? 0 : 1) + (this.awake.has(this.ahead) ? 0 : 1); }
  /** The first group comes once you have been beside him for a while, the second one after a pause. Neither waits for ever. */
  protected wake(s: Flight) {
    const g = this.bombers[0], range = Math.hypot(g.pos.x, g.pos.z);
    if (g.state !== 'flying') return;
    if (!this.warned && !s.onGround && range < D.heard) { this.warned = true; this.say('MiG-29s are taking off from a base near the border. They will need some minutes. Find him before they do', false, 'GROUND'); }
    if (!this.awake.has(0)) { if (this.metAt && this.time > this.metAt + D.calm || range < D.first) this.send(s, this.fighters.filter(b => b.id < this.ahead), 1); return; }
    if (this.awake.has(this.ahead)) return;
    if (!this.coming.length) this.beatenAt ||= this.time;
    if (this.beatenAt && this.time > this.beatenAt + D.pause || range < D.second) this.send(s, this.fighters.filter(b => b.id >= this.ahead), -1);
  }
  /** They turn up on his right, or on his left (-1), one behind the other, and head for him. */
  private send(s: Flight, group: Fighter[], hand: number) {
    const g = this.bombers[0], f = norm(v3(g.vel.x, 0, g.vel.z)), k = D.flank;
    const spot = (side: number, n: number) => v3(g.pos.x + f.x * k.ahead - f.z * side * (k.side + n * k.gap), g.pos.y + k.above + n * 300, g.pos.z + f.z * k.ahead + f.x * side * (k.side + n * k.gap));
    // Nobody may turn up right in front of you.
    const side = len(sub(spot(hand, 0), s.pos)) < k.clear ? -hand : hand;
    group.forEach((b, n) => {
      const pos = spot(side, n), to = norm(v3(g.pos.x - pos.x, 0, g.pos.z - pos.z));
      Object.assign(b, { pos, vel: v3(to.x * DUEL.cruise, 0, to.z * DUEL.cruise), up: v3(0, 1, 0), nextMissile: this.time, nextShot: this.time });
      this.awake.add(b.id);
    });
    const many = group.length > 1, n = ['No', 'One', 'Two', 'Three'][group.length], more = hand < 0 ? ' more' : '', at = (Math.round(Math.atan2(group[0].pos.x - g.pos.x, g.pos.z - group[0].pos.z) / (Math.PI / 4)) + 8) % 8;
    const from = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][at];
    this.log.push(`${many ? `${n}${more}` : more ? 'One more' : 'One'} MiG-29${many ? 's' : ''} came for the defector`);
    this.say(`${many ? `${n}${more} MiG-29s are` : `${more ? 'One more' : 'A'} MiG-29 is`} coming from the ${from}. Heat seekers only. ${many ? 'One will go for you, the rest for Guest' : 'Keep it away from Guest'}`, true, 'GROUND');
    if (this.metAt) this.say(more ? 'More of them? Please, do not leave me' : 'They have found me. I cannot fight, I have nothing', true);
    this.refresh(Infinity);
    if (this.recognised && !this.flying()[this.selected]) this.select(this.best(s));
  }
  /** Nobody flies them before they turn up. */
  protected fly(b: Fighter, s: Flight, dt: number) {
    if (!this.awake.has(b.id)) return;
    if (b.frame.state('electrics') === 2) b.faint = undefined;
    super.fly(b, s, dt);
  }
  protected markOf(s: Flight) {
    if (!this.bomberOf(s)) return super.markOf(s);
    this.aimed++;
    this.log.push('Missile fired at the defector');
    this.say(this.aimed > 1 ? 'Another missile! Get him off me!' : 'Missile behind me! Flares!', true);
    return 2;
  }

  // What you do to him by mistake

  protected wound(h: Hit) {
    if (h.target !== this.mate) { super.wound(h); return; }
    super.wound({ ...h, target: this.known.length });
    this.mine = this.bombers[0].state === 'lost';
    this.settle(this.mate, 'friend', 'Stop! That is the defector');
  }

  protected conclude() {
    if (this.phase !== 'defend') return;
    const b = this.bombers[0];
    if (b.state === 'lost') { this.guest.gone = 'shot'; this.phase = 'failed'; this.failure = this.mine ? 'You shot down the defector. He ejected in time' : 'The defector was shot down. He ejected in time'; }
    else if (b.state === 'safe') { this.phase = 'home'; this.recalled = true; if (!this.recognised) this.settle(this.mate, 'friend', 'That one is landing. It is our guest'); }
  }

  // What you see and hear

  fix(s: Flight): Fix | null { return this.phase === 'home' ? this.afterwards(s) : super.fix(s); }
  others(s: Flight): Other[] { return super.others(s).filter(o => o.id !== undefined).map(o => o.side === 'friend' ? { ...o, type: 'MIG-31' } : o); }
  get hunt() { const h = super.hunt; return h.targets.some(Boolean) ? h : { ...h, none: this.waiting ? 'No fighters yet. Staying with you' : 'The sky is clear. Staying with you' }; }
  /** Seconds until he is under the cover of the airfield. */
  get toCover() { const b = this.bombers[0]; return Math.max(0, Math.hypot(b.pos.x, b.pos.z) - D.safe) / (b.hurt ? D.hurt : D.speed); }
  objective(s: Flight): string {
    const b = this.bombers[0], t = Math.ceil(this.toCover), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (this.phase === 'home') return this.parked ? 'The defector has landed and left the runway. Return and land' : this.stage === 'roll' || this.stage === 'taxi' ? 'The defector is down. Wait until he has left the runway, then land' : 'The defector is safe and will land first, from the north. Then it is your turn';
    if (this.phase !== 'defend') return '';
    if (s.onGround) return `A lone MiG-31 is coming from the east and wants to land here. He is safe in ${clock}. Take off and meet him`;
    if (!this.recognised) return `Find the defector: follow STEER, ${(len(sub(b.pos, s.pos)) / 1000).toFixed(0)} km. ${this.doubt(s)}`;
    const d = len(sub(b.pos, s.pos)) / 1000, up = this.coming.length, far = d.toFixed(d < 9.95 ? 1 : 0);
    if (up) return `MiG-29s: ${up}. Keep them off the defector, ${far} km away, safe in ${clock}`;
    return `Defector ${far} km away, safe in ${clock}. ${d > 6 ? 'Follow STEER and join him' : this.waiting ? 'Stay beside him and watch the radar' : 'The sky is clear. Bring him home'}`;
  }
}
