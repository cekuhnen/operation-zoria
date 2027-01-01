import { Airframe, CARGOJET, GLOBALEYE } from './airframe';
import { DUEL, type Fighter, type Sides } from './duel';
import { type Bomber, ESCORT, Escort, type Job, flat } from './escort';
import { fighterAttitude, stepFighter } from './fighter';
import { type Flight, axes } from './flight';
import { type Fix, type Other, random } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { inView } from './memory';
import type { Voice } from './radio';
import { clearLine } from './radar';
import type { Hit } from './weapons';
import type { Look } from './wingman';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const DEG = Math.PI / 180, MANY = ['No', 'One', 'Two', 'Three'];

export const OWL = {
  /** The radar plane circles over the sea north-east of Fårö: bearing and metres from home, how wide the circle is, how high, and metres a second. */
  bearing: 48, out: 62000, circle: 8000, height: 8500, speed: 190,
  /** Attacked, it switches its radar off and dives for home, this fast and this low, losing so many metres a second. Home covers it from `safe`. */
  run: 240, low: 1300, dive: 65, safe: 14000,
  /** It runs from an attacker this near, and climbs back once they are all this far away. Its radar shows you nothing from below `sees` metres. */
  near: 27000, clear: 40000, sees: 4000,
  /** You have joined it from here. Then it stays quiet for so many seconds. Without you the enemy begins after `patience` seconds. */
  join: 9000, calm: 14, patience: 420,
  /** The cargo flight from Helsinki to Copenhagen: its course in degrees, how far it passes from the middle of the circle on one side or the other, where it comes into the picture, its height and speed, and where it is gone. */
  cargo: { course: [203, 227], pass: 9000, start: [57000, 67000], height: 9200, speed: 232, gone: 60000, body: 28, /** Seconds before the end of the plan at which its echo is noticed. */ odd: 95 },
  /** The fighters below it: metres to the side of each other, below its middle, and behind it. */
  hidden: { side: 21, below: 13, back: 4 },
  /** They leave it this near the radar plane, or this near the middle of its circle. */
  spring: { near: 14000, middle: 12000 },
  /** Finding them before that: with your eyes or Two's from here, with the camera while you point at the cargo flight, or with the narrow radar search, which counts engines, for so many seconds. */
  find: { eyes: 3500, camera: 7000, pod: 12000, cone: 14 * DEG, look: 1.5, radar: 24000, along: 0.6, read: 4 },
  /** The bait: seconds after the cargo flight, from where, and where it waits, seen from the middle of the circle. It turns away from a radar on it from `shy`, or from anybody `close`, and comes back after a while. It fights only whoever comes within `fight`. */
  bait: { after: 22, from: [112, 140], start: 88000, near: 46000, far: 82000, shy: 42000, close: 15000, fight: 14000, keep: 22000, stay: 40, back: 75 },
  /** With two or more, the first one of a group goes for you when you are this near. */ turn: 22000,
  /** Seconds that they stay after the trap. */ endurance: 480,
};
const K = OWL;
const SIDES: Sides = { foe: 'SU-35', friend: 'CARGO 71', type: 'Su-35', a: 'an Su-35', hostile: 'a Russian Su-35', mine: 'the cargo flight', leave: 'a cargo flight. Leave it', one: 'a civil cargo flight' };

export const UGGLA: Job = {
  ...ESCORT, start: K.out, safe: K.safe, height: K.height, speed: K.speed, hurt: 195, turn: 0.05,
  first: K.bait.start, second: K.bait.start, gap: 0, early: { cadet: 1, pilot: 2, veteran: 2 }, later: { cadet: 1, pilot: 2, veteran: 3 },
  round: 0.075, burst: 1.3, shock: [0.14, 0.42], flares: 0.6, fire: 12, burns: 0.35,
  planes: 1, plan: GLOBALEYE, kind: 'globaleye', reach: 9, near: 7, body: 19, boom: 32, stubborn: true, cargo: false, at: 0, descent: Infinity,
  place(roll) {
    const [a, b] = K.bait.from, way = a + roll() * (b - a), middle = flat(K.bearing, K.out, K.height);
    return { goal: middle, base: v3(middle.x, K.height, middle.z + K.circle), first: way, second: way };
  },
  voice: 'UGGLA', label: 'UGGLA', name: () => 'UGGLA', who: () => 'Uggla',
  words: {
    them: 'Uggla', Them: 'Uggla', one: 'the radar plane', launched: '', away: '', safe: 'Your airfield covers us now. Thank you. Nobody watches the sea until we are back', limping: 'has reached the cover of your airfield. Thank you',
    failing: 'is badly hit. We have to go home. Stay with us', goingOn: 'is badly hit. We have to go home. Stay with us', down: 'is down. All seven aboard jumped and have good parachutes. A ship is on its way to them',
    lost: ['The radar plane was shot down'], never: '', stop: 'Stop! You are hitting us!', flares: 'It followed our flares', waiting: () => '', leg: () => '', home: '', join: '',
  },
};

/**
 * A Swedish S 106 GlobalEye, call sign Uggla (owl), circles off Gotland and sees everything that flies between the Gulf of Finland and Kaliningrad. You guard it, and fly on its radar picture with your own radar silent.
 * The other side cannot take off unseen, so it wants the radar plane gone. Two fighters come as bait and turn away again, to pull you out. The real attack has been in the picture all the time:
 * Su-35s close below a civil cargo flight, in its echo. Whoever looks at the cargo flight finds them early. Otherwise they break out right beside the radar plane, which has to go dark and dive. All of it is invented.
 */
export class Owl extends Escort {
  /** Seconds at which you joined it, the cargo flight came into the picture, and the hidden ones left it. 0: not yet. */
  metAt = 0; begunAt = 0; sprungAt = 0;
  /** Who found them below the cargo flight before they were ready, or nobody. */
  found: '' | 'eyes' | 'camera' | 'radar' | 'two' = '';
  /** Its radar is off, and it is on the run. */
  dark = false;
  /** It stayed on its post, or came back to it. */
  kept = false;
  /** So many of the bait went home because you had seen through it. */
  quit = 0;
  /** How often it had to switch off. */
  blinded = 0;
  private readonly middle: Vec3;
  private readonly lane: { way: Vec3; from: Vec3 };
  /** The bait keeps away now, and since when. */
  private shy = false;
  private turned = 0;
  private teased = 0;
  private lured = false;
  private odd = false;
  private real = false;
  private filmed = 0;
  private counted = 0;
  private told = 0;
  /** You have chosen a target yourself, so STEER leads to it and not to the radar plane. */
  private picked = false;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot') {
    super(seed, load, level, UGGLA);
    this.middle = { ...this.point };
    // Its own dice: no two flights meet it in the same way.
    const c = K.cargo, dice = random(seed ^ 0x0c71), among = ([a, b]: readonly number[]) => a + dice() * (b - a), way = flat(among(c.course), 1), left = v3(way.z, 0, -way.x), from = add(this.middle, add(scale(left, dice() < 0.5 ? c.pass : -c.pass), scale(way, -among(c.start))));
    from.y = c.height;
    this.lane = { way, from };
    Object.assign(this.ally, { pos: { ...from }, vel: scale(way, c.speed), bank: 0, frame: new Airframe(CARGOJET), mute: false, reach: 14, gone: 'left' });
    // On its circle, clockwise.
    const b = this.owl;
    b.pos = add(this.middle, v3(0, 0, K.circle)); b.vel = v3(-K.speed, 0, 0);
    this.mirror(b);
    this.weapons.told = i => this.linked && i < this.fighters.length && !!this.contact(i);
    this.refresh(Infinity);
  }
  get owl(): Bomber { return this.bombers[0]; }
  /** Its radar works for you: everything that flies is on your displays, and guides your missiles. */
  get linked() { const b = this.bombers?.[0]; return !!b && b.state === 'flying' && !b.hurt && !this.dark && b.pos.y > K.sees; }
  /** The fighters that came openly. */
  get baits() { return this.fighters.filter(b => b.id < this.ahead); }
  /** Those below the cargo flight. */
  get lurkers() { return this.fighters.filter(b => b.id >= this.ahead); }
  /** Fighters that are known and have not given up. */
  get coming() { return this.fighters.filter(b => this.awake.has(b.id) && !b.gone && b.plan !== 'leave'); }
  /** The cargo flight is in the picture. */
  get cargo() { return this.begunAt > 0 && !this.ally.gone ? this.ally : null; }

  protected get sides() { return SIDES; }
  get allyFlies() { return 'cargojet' as const; }
  protected ceiling() { return 10500; }
  protected get endurance() { return this.sprungAt ? this.sprungAt + K.endurance : Infinity; }
  /** They can be seen below the cargo flight, if anybody looks. Nobody has them on a display. */
  present(b: Fighter) { return this.shows(b) || !this.sprungAt && b.id >= this.ahead && !!this.cargo; }

  // Everybody of ours, and the cargo flight

  protected homeward(dt: number) {
    this.haul(dt);
    const b = this.owl;
    if (b.state === 'lost' || !this.burn(b, dt)) return;
    const { x, z } = b.pos, y = b.pos.y, sink = b.vel.y;
    let to: Vec3, pace = K.speed;
    if (b.state === 'safe') to = this.ring(v3(), 9000, b.pos, 2500);
    else if (this.dark) {
      // Home, but never towards whoever is after it.
      const near = this.attackers()[0], home = norm(v3(-x, 0, -z)), off = near ? norm(v3(x - near.pos.x, 0, z - near.pos.z)) : home, way = norm(add(scale(home, 0.9), scale(off, near && len(sub(near.pos, b.pos)) < 20000 ? 0.8 : 0)));
      to = v3(x + way.x * 9000, K.low, z + way.z * 9000);
      pace = b.hurt ? UGGLA.hurt : K.run;
    } else to = Math.hypot(x - this.middle.x, z - this.middle.z) > K.circle * 2 ? { ...this.middle } : this.ring(this.middle, K.circle, b.pos, K.height);
    this.cruise(b, to, dt, pace, this.dark ? 0.075 : UGGLA.turn);
    // Down much faster than an airliner, and up as fast as it can.
    const most = this.dark ? K.dive : 28, want = clamp((to.y - y) * 0.08, -most, 18);
    b.vel.y = sink + clamp(want - sink, -9 * dt, 6 * dt);
    b.pos.y = y + b.vel.y * dt;
    this.mirror(b);
    this.stream('bomber0', b.frame, b.pos, b.body.att, dt);
    if (b.state === 'flying' && (this.dark || b.hurt) && Math.hypot(b.pos.x, b.pos.z) < K.safe) {
      b.state = 'safe';
      this.log.push('Uggla left its post and reached the cover of your airfield');
      this.say(b.hurt ? `Uggla ${UGGLA.words.limping}` : UGGLA.words.safe, true);
    }
  }
  /** The next point on a circle, clockwise as seen from above. */
  private ring(middle: Vec3, r: number, at: Vec3, y: number) { const a = Math.atan2(at.x - middle.x, -(at.z - middle.z)) + 0.55; return v3(middle.x + Math.sin(a) * r, y, middle.z - Math.cos(a) * r); }
  private haul(dt: number) {
    const m = this.ally, c = K.cargo;
    if (!this.begunAt || m.gone) return;
    // Once the fighters are out, its crew turns away to the right, out of the fight.
    const way = this.sprungAt ? norm(v3(this.lane.way.x - this.lane.way.z * 0.9, 0, this.lane.way.z + this.lane.way.x * 0.9)) : this.lane.way;
    stepFighter(m, v3(m.pos.x + way.x * 400, c.height, m.pos.z + way.z * 400), scale(way, c.speed), [], dt, 6, 250);
    this.stream('ally', m.frame, m.pos, fighterAttitude(m), dt);
    if (!this.sprungAt) this.tuck();
    if (len(sub(m.pos, this.middle)) > c.gone && dot(sub(m.pos, this.middle), way) > 0) m.gone = 'left';
  }
  /** Side by side, close below it. */
  private tuck() {
    const m = this.ally, f = norm(m.vel), right = v3(-f.z, 0, f.x), all = this.lurkers;
    all.forEach((b, i) => {
      const side = (i - (all.length - 1) / 2) * K.hidden.side;
      Object.assign(b, { pos: add(m.pos, add(scale(right, side), add(scale(f, -K.hidden.back - Math.abs(side) * 0.4), v3(0, -K.hidden.below, 0)))), vel: { ...m.vel }, up: v3(0, 1, 0), g: 1, throttle: 0.6 });
    });
  }

  // What the other side does

  /** Fighters that are after the radar plane or near enough to be, the nearest first. */
  private attackers() { const at = this.owl.pos; return this.coming.filter(b => !this.teasing(b)).sort((p, q) => len(sub(p.pos, at)) - len(sub(q.pos, at))); }
  /** The bait only wants to be followed, until the trap is sprung. */
  private teasing(b: Fighter) { return b.id < this.ahead && !this.sprungAt; }
  /** Said a little later: something urgent takes away whatever still waits to be said. */
  private readonly words: { at: number; text: string; from: Voice }[] = [];
  private after(seconds: number, text: string, from: Voice = 'UGGLA') { this.words.push({ at: this.time + seconds, text, from }); }
  protected wake(s: Flight) {
    for (const w of this.words) if (this.time > w.at) this.say(w.text, false, w.from);
    while (this.words[0] && this.time > this.words[0].at) this.words.shift();
    const b = this.owl, away = len(sub(s.pos, b.pos));
    if (b.state !== 'flying' || this.phase !== 'defend') return;
    if (!this.metAt && !s.onGround && away < K.join) {
      this.metAt = this.time;
      this.log.push('Joined the radar plane');
      this.say('Good to see you. From now on you fly on our eyes: all that we see is on your displays, and it guides your radar missiles too. Keep your own radar silent, and nobody hears you coming', true);
    }
    if (!this.begunAt) { if (this.metAt && this.time > this.metAt + K.calm || this.time > K.patience) this.begin(); return; }
    if (!this.lured && !this.sprungAt && this.time > this.begunAt + K.bait.after) this.bait();
    if (this.lured && !this.sprungAt) this.tease(s);
    if (!this.sprungAt) this.approach(s);
    this.flee(b);
  }
  private begin() {
    this.begunAt = this.time;
    this.ally.gone = '';
    this.tuck();
    this.say('New contact in the north-east: Cargo 71, Helsinki to Copenhagen, as every day. It answers as it should. A little early today');
  }
  private bait() {
    this.lured = true;
    const all = this.baits, way = norm(sub(v3(this.post(all[0]).x, 0, this.post(all[0]).z), v3(this.middle.x, 0, this.middle.z)));
    all.forEach((b, i) => {
      Object.assign(b, { pos: v3(this.middle.x + way.x * (K.bait.start + i * 400) - way.z * i * 1600, 8600 + i * 300, this.middle.z + way.z * (K.bait.start + i * 400) + way.x * i * 1600), vel: scale(way, -DUEL.cruise), up: v3(0, 1, 0) });
      this.awake.add(b.id);
    });
    this.turned = this.time;
    const two = all.length > 1;
    this.log.push(`${two ? 'Two fighters' : 'A fighter'} came from the south-east`);
    this.say(`${two ? 'Two fighters' : 'A fighter'} from the south-east, high and fast, straight at us. That is quick. Somebody does not like to be watched`, true);
    this.refresh(Infinity);
    if (!this.flying()[this.selected]) this.select(this.best(this.at!));
  }
  /** Come near, turn away as soon as somebody comes, and come near again. */
  private tease(s: Flight) {
    const k = K.bait, up = this.baits.filter(b => !b.gone && b.plan !== 'leave');
    if (!up.length) return;
    const near = Math.min(...up.map(b => len(sub(b.pos, s.pos)))), chased = !s.onGround && (near < k.close || near < k.shy && this.radar.emits), here = Math.min(...up.map(b => Math.hypot(b.pos.x - this.middle.x, b.pos.z - this.middle.z))) < k.near + 9000;
    if (!this.shy && here && (chased || this.time > this.turned + k.stay)) {
      this.shy = true; this.turned = this.time;
      if (!this.teased++) this.say(`${up.length > 1 ? 'They turn' : 'It turns'} away again. No missile, no radar on us. Do not let ${up.length > 1 ? 'them' : 'it'} pull you far out`, true);
    } else if (this.shy && this.time > this.turned + k.back && near > k.close) {
      this.shy = false; this.turned = this.time;
      if (this.teased === 1) this.say(`${up.length > 1 ? 'They are' : 'It is'} coming back. In and out, in and out. What do they want?`);
    } else if (!this.shy && !here) this.turned = this.time;
  }
  protected post(b: Fighter) {
    if (!this.middle) return super.post(b);
    const base = super.post(b), a = Math.atan2(base.x, -base.z), out = this.shy ? K.bait.far : K.bait.near;
    return this.sprungAt ? { ...this.owl.pos } : v3(this.middle.x + Math.sin(a) * out, 8600, this.middle.z - Math.cos(a) * out);
  }

  /** The cargo flight comes nearer. Five times a second: has anybody looked at it, or is it near enough? */
  private approach(s: Flight) {
    const m = this.ally, f = K.find, to = sub(m.pos, s.pos), d = len(to) || 1, b = this.owl, off = dot(to, axes(s.att).fwd) / d;
    if (m.gone) return;
    const middle = Math.hypot(m.pos.x - this.middle.x, m.pos.z - this.middle.z);
    if (!this.odd && this.level !== 'veteran' && middle < K.cargo.speed * K.cargo.odd + K.spring.middle) {
      this.odd = true;
      this.say(this.level === 'cadet' ? 'Strange: the echo of Cargo 71 is much larger than yesterday. Could somebody have a look at it?' : 'Cargo 71 gives a larger echo than yesterday. Well, perhaps it is a larger plane');
    }
    const clear = !s.onGround && clearLine(s.pos, m.pos);
    this.filmed = clear && d < (this.weapons.load.pod ? f.pod : f.camera) && off > Math.cos(f.cone) && !this.radar.overcast ? this.filmed + 0.2 : 0;
    this.counted = this.radar.mode === 'narrow' && this.radar.tracks[this.mate] && !this.radar.tracks[this.mate]!.ir && d < f.radar && off > Math.cos(f.cone) && Math.abs(dot(to, m.vel)) / (d * len(m.vel)) > f.along ? this.counted + 0.2 : 0;
    if (clear && d < f.eyes && inView(s, m.pos)) this.spring(s, 'eyes');
    else if (this.filmed > f.look) this.spring(s, 'camera');
    else if (this.counted > f.read) this.spring(s, 'radar');
    else if (this.flock.some(w => len(sub(w.pos, m.pos)) < f.eyes && clearLine(w.pos, m.pos))) this.spring(s, 'two');
    else if (len(sub(m.pos, b.pos)) < K.spring.near || middle < K.spring.middle) this.spring(s, '');
  }
  /** Out from under the cargo flight, because it is time or because somebody has seen them. */
  private spring(s: Flight, by: Owl['found']) {
    const all = this.lurkers, n = MANY[all.length], many = all.length > 1, them = many ? 'them' : 'it';
    this.sprungAt = this.time;
    this.found = by;
    for (const b of all) { this.awake.add(b.id); this.known[b.id].named = true; Object.assign(b, { nextMissile: this.time + 5, nextShot: this.time + 3 }); }
    if (by) {
      this.log.push(`${n} Su-35${many ? 's' : ''} found below the cargo flight`);
      const how = { eyes: `Look below the cargo flight! ${n} Su-35${many ? 's' : ''}, right under its belly`, camera: `Your camera has ${them}: ${n.toLowerCase()} Su-35${many ? 's' : ''}, right under the belly of Cargo 71`, radar: `Your radar counts too many engines there. ${n} fighter${many ? 's' : ''} below Cargo 71`, two: `Fighters! ${n} Su-35${many ? 's' : ''}, right under the belly of the cargo flight` }[by];
      this.say(how, true, by === 'two' ? 'TWO' : 'UGGLA');
      this.after(4.5, `So that was the plan. Well seen! ${many ? 'They are' : 'It is'} breaking away. Stop ${them} before ${many ? 'they reach' : 'it reaches'} us`);
    } else {
      this.log.push(`${n} Su-35${many ? 's' : ''} came out from below the cargo flight`);
      this.say(`Fighters, right beside us! ${n}, out from under Cargo 71!`, true);
    }
    this.after(10, 'What was that below us? We turn away, we turn away!', 'CARGO');
    this.refresh(Infinity);
    // Whoever is in the middle of a fight keeps that target.
    const now = this.fighters[this.selected], busy = now && !now.gone && this.awake.has(now.id) && len(sub(now.pos, s.pos)) < 9000;
    if (!busy) { this.picked = false; this.select([...all].sort((p, q) => len(sub(p.pos, s.pos)) - len(sub(q.pos, s.pos)))[0].id); }
  }
  /** Dark and down while somebody is near, and back up once nobody is. */
  private flee(b: Bomber) {
    if (!this.sprungAt) { if (b.hurt) this.dark = true; return; }
    const all = this.attackers(), near = all.length ? len(sub(all[0].pos, b.pos)) : Infinity, baits = this.baits.filter(o => this.coming.includes(o)).length;
    if (!this.real && (baits || this.found) && this.time > this.sprungAt + 14) {
      this.real = true;
      if (this.found) { this.giveUp(); return; }
      this.say(`The ${baits > 1 ? 'two' : 'one'} in the south-east ${baits > 1 ? 'have' : 'has'} turned round too, and this time ${baits > 1 ? 'they mean' : 'it means'} it`, true, 'GROUND');
    }
    // The crew needs a moment to understand it, and you to hear the first call.
    if (!this.dark && this.time > this.sprungAt + 4.5 && (near < K.near || b.hurt)) {
      this.dark = true; this.blinded++;
      this.log.push('Uggla switched its radar off and dived');
      this.say(this.blinded > 1 ? 'They are coming again. Radar off, we go down' : 'Radar off, we dive for home. You are on your own eyes now: switch your radar on, and keep them off us!', true);
    } else if (this.dark && !b.hurt && near > K.clear && all.length) {
      this.dark = false;
      this.say('We have some air again. We climb and switch the radar on');
    }
  }

  /** Without the surprise the bait has no reason to stay. Only one that is in a fight with you goes on. */
  private giveUp() {
    const off = this.baits.filter(b => !b.gone && (!this.awake.has(b.id) || len(sub(b.pos, this.at!.pos)) > 25000));
    for (const b of off) b.gone = 'left';
    this.quit = off.length;
    if (!off.length) return;
    const many = off.length > 1;
    this.log.push(`${many ? 'Two fighters' : 'A fighter'} from the south-east gave up, because the trap was found out`);
    this.say(`${this.lured ? `The ${many ? 'two' : 'one'} in the south-east` : `${many ? 'Two more' : 'One more'} on the way from the south-east`} ${many ? 'have' : 'has'} turned round and ${many ? 'fly' : 'flies'} home. Without the surprise their plan is worth nothing`, true, 'GROUND');
  }

  protected aware(b: Fighter, s: Flight, d: number) { return super.aware(b, s, d) && (!this.teasing(b) || d < (b.plan === 'patrol' ? K.bait.fight : K.bait.keep)); }
  private sweeps(b: Fighter) { return b.id === 0 && this.ahead > 1 || b.id === this.ahead && this.fighters.length - this.ahead > 1; }
  protected prey(b: Fighter, s: Flight): Flight {
    const own = super.prey(b, s);
    if (!this.middle || !this.bomberOf(own)) return own;
    if (this.teasing(b)) return s;
    const d = len(sub(s.pos, b.pos));
    return this.sweeps(b) && d < K.turn && !this.sheltered(s) && this.aware(b, s, d) ? s : own;
  }
  /** Nobody flies them before they turn up. */
  protected fly(b: Fighter, s: Flight, dt: number) { if (this.awake.has(b.id)) super.fly(b, s, dt); }

  // What your own weapons do by mistake

  protected wound(h: Hit) {
    const own = this.own;
    super.wound(h);
    if (h.target !== this.mate) return;
    if (!own) this.news = 'Stop! You are hitting the cargo flight';
    if (this.ally.gone === 'shot') this.failure = 'You shot down a civil cargo flight. Its two pilots got out in time';
  }
  step(s: Flight, dt: number) {
    super.step(s, dt);
    if (!s.crashed && !s.onGround && this.cargo && len(sub(this.ally.pos, s.pos)) < K.cargo.body) this.stop(s, 'You collided with the cargo flight');
  }
  protected conclude() {
    if (this.phase !== 'defend') return;
    const b = this.owl;
    if (b.state === 'lost') { this.phase = 'failed'; this.failure = UGGLA.words.lost[0]; return; }
    if (b.state === 'safe') {
      // Nobody has done anything for it.
      if (!this.metAt) { this.phase = 'failed'; this.failure = 'The radar plane had to flee alone, and nobody watches the sea now'; return; }
      this.phase = 'home'; this.recalled = true; return;
    }
    // Whoever is far away and on the way home is no danger any more.
    if (!this.sprungAt || this.fighters.some(o => !o.gone && !(o.plan === 'leave' && len(sub(o.pos, b.pos)) > 15000))) return;
    this.phase = 'home'; this.recalled = true;
    this.kept = !b.hurt; this.dark = b.hurt;
    this.say(b.hurt ? 'They are gone. We limp home. Thank you for staying with us' : 'They are gone. We climb back to our post, and the radar is on. We see the whole sea again. Thank you', true);
  }

  // What you see and hear

  protected refresh(dt: number) {
    super.refresh(dt);
    // Its radar goes round once a second.
    if (this.linked && this.time > this.told + 1) { this.told = this.time; this.picture.tell(this.planes, this.time, true); }
  }
  locate(s: Flight, i: number): Fix | null {
    const f = super.locate(s, i), b = this.contact(i);
    // Better than the last report, and better than what the infrared sensor guesses.
    if (!f || !b || !this.linked || f.source === 'VISUAL' || f.source === 'RADAR') return f;
    const { mark: _, ...rest } = f;
    return { ...rest, source: 'GROUND', pos: { ...b.pos }, vel: { ...b.vel }, link: 'UGGLA' };
  }
  sighted(s: Flight, but: number): Other[] {
    const seen = super.sighted(s, but);
    if (!this.linked) return seen;
    return [...seen.filter(o => o.id === this.mate), ...this.fighters.filter(b => this.contact(b.id) && !b.gone && b.id !== but).map(b => ({ id: b.id, name: this.title(b.id), side: this.sideOf(b.id), pos: b.pos, vel: b.vel }))];
  }
  others(s: Flight): Other[] { return super.others(s).map(o => o.name === SIDES.friend ? { ...o, type: 'CIVIL' } : o.name === 'UGGLA' && (this.dark || this.owl.hurt) && this.phase === 'defend' ? { ...o, trouble: true } : o); }
  next(s?: Flight) { super.next(s); this.picked = true; }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  launch(s: Flight) { const no = super.launch(s); if (!no) this.picked = true; return no; }
  /** While the bait plays, STEER leads to the radar plane: going out is your own decision. */
  fix(s: Flight): Fix | null {
    if (this.phase === 'home') return this.afterwards(s);
    if (this.sprungAt || this.picked && this.flying()[this.selected]) return super.fix(s);
    const b = this.owl;
    return { source: 'FLY TO', name: 'UGGLA', pos: { ...b.pos }, vel: { ...b.vel } };
  }
  /** Two flies over to the cargo flight and has a look. */
  sweep(): Look | null {
    const there = () => this.sprungAt ? null : this.cargo;
    return there() ? { spot: () => this.cargo, open: () => !!there(), near: 0, time: 1, seen: () => '' } : null;
  }
  objective(s: Flight): string {
    const b = this.owl, d = len(sub(b.pos, s.pos)) / 1000, far = d.toFixed(d < 9.95 ? 1 : 0), up = this.coming.length;
    if (this.phase === 'home') return this.kept ? 'Uggla is back on its post and watches the sea. Return home and land' : 'Uggla is under the cover of your airfield. Return home and land';
    if (this.phase !== 'defend') return '';
    if (s.onGround && !s.flown) return `Uggla, our radar plane, circles over the sea ${Math.round(Math.hypot(b.pos.x, b.pos.z) / 1000)} km away. Take off, follow STEER and climb`;
    if (this.sprungAt) return `Fighters: ${up}. Keep them off Uggla, ${far} km away${this.dark ? `\n${b.hurt ? 'It is badly hit and flies home' : 'Its radar is off: use your own (full stop)'}` : '\nIts radar works for you'}`;
    if (!this.metAt) return `Join Uggla: follow STEER, ${far} km. Climb on the way`;
    return `Guard Uggla, ${far} km away. It sees for you: keep your radar silent (full stop)${up ? `\nFighters: ${up}, waiting far out. Q chooses one if you want to go for ${up > 1 ? 'them' : 'it'}` : ''}`;
  }
}
