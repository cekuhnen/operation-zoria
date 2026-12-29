import { type Edge, big, clock, count } from './border';
import type { Flight } from './flight';
import { type Flyer, Heavies, type Place } from './heavies';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, v3 } from './math';
import { HAUKKA } from './pair';
import { AIRFIELD, REGIONS, ROAD, type Strip, groundHeight, onStrip, useBase } from './terrain';

/** `waves`: bombers in each, with `carry` cruise missiles under each. `time`: seconds until the first wave launches, `gap` until the next one. `stands`: hits after which the airfield can still be repaired. `scouts`: drones that look for the road. */
export const ROAD_LEVELS: Record<Level, { waves: number[]; carry: number; time: number; gap: number; stands: number; scouts: number; battery: number; flares: number; /** Fighters beside the bombers. Nobody helps you against them. */ foes: number }> = {
  cadet: { waves: [1, 2], carry: 2, time: 500, gap: 480, stands: 1, scouts: 1, battery: 1, flares: 0.12, foes: 1 },
  pilot: { waves: [1, 2], carry: 2, time: 460, gap: 440, stands: 1, scouts: 1, battery: 2, flares: 0.2, foes: 1 },
  veteran: { waves: [2, 3], carry: 2, time: 450, gap: 430, stands: 1, scouts: 2, battery: 3, flares: 0.3, foes: 1 },
};
export const roadRules = (level: Level, edge?: Pick<Edge, 'bombers'>) => ({ ...ROAD_LEVELS[level], waves: Heavies.fewer(ROAD_LEVELS[level].waves, edge) });
export const ROADS = {
  spread: 26, line: 45000, height: 6500,
  goal: { x: 420, z: 300 }, battery: { x: -650, z: 900 },
  /** The first missiles strike your runway this many seconds after you have left it, and never while you are this near. */ strike: 45, clear: 3000,
  /** Craters on the runway: metres across it and along it. */ craters: [[-6, -760], [9, -240], [-3, 330], [7, 820]],
  /** Scouts: seconds after the first wave's launch until the first is over the road, between two of them, and how long before that they are reported. From how far they recognise what stands there. */
  scout: { after: 190, gap: 70, told: 300, sight: 2500, speed: 50, height: 150 },
  /** Hits after which nobody can land on the road, and seconds until a short strip is clear at home after that. */ road: 1, reopen: 90,
  /** Standing within this distance of a hit on the road, in metres, you are lost with it. You are warned this many seconds before. */ danger: 400, warn: 45,
};
const K = ROADS;

/**
 * Your runway is hit just after you have left it. While the crews fill the craters, you land on a road in the forest, rearm there and take off again:
 * more bombers are on their way to finish the airfield. A slow drone looks for the road. The situation is invented.
 */
export class RoadBase extends Heavies {
  readonly rules: ReturnType<typeof roadRules>;
  /** Where you land now. */
  base: Strip = AIRFIELD;
  /** The runway at home is full of craters. */
  closed = false;
  /** They know which road it is. */
  found = false;
  /** Times you have landed on the road. */
  landings = 0;
  private airborne = 0;
  private reopens = Infinity;
  private grounded = true;
  private warned = new Set<number>();

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Pick<Edge, 'bombers' | 'jets'> = {}) {
    super(seed, load, level);
    const r = this.rules = roadRules(level, edge), D = Math.PI / 180, bearing = (REGIONS.lapland.visitors!.from + this.roll() * K.spread) * D, at = (q: { x: number; z: number }) => v3(q.x, groundHeight(q.x, q.z), q.z);
    this.lures = r.flares;
    this.places.push({ name: 'airfield', pos: at(K.goal), hits: 0, stands: r.stands, vital: true }, { name: 'road', pos: at(ROAD), hits: 0, stands: K.road, vital: false });
    this.battery = { pos: at(K.battery), left: r.battery, ready: 0 };
    for (const b of this.fighters.slice(r.foes)) b.gone = 'left';
    this.muster(r.waves.map((bombers, i) => ({ bombers, time: r.time + i * r.gap })), { bearing, line: K.line, height: K.height, carry: r.carry });
    for (let i = 0; i < r.scouts; i++) {
      const S = K.scout, a = bearing + (this.roll() - 0.8) * 0.7, d = S.speed * S.told, x = ROAD.x + Math.sin(a) * d, z = ROAD.z - Math.cos(a) * d;
      this.send('drone', v3(x, groundHeight(x, z) + S.height, z), v3(-Math.sin(a) * S.speed, 0, Math.cos(a) * S.speed), 1, r.time + S.after + i * S.gap - S.told);
    }
    // Nobody can come to help tonight.
    this.join(HAUKKA, v3(-this.course.x * 26000, 5200, -this.course.z * 26000), v3(0.55, 0, -0.84), 600, { jets: 0 });
    this.number(r.scouts + this.bears.length * r.carry);
  }
  /** Drones that are looking for the road. */
  private scout(f: Flyer) { return f.what === 'drone'; }
  protected nameOf(i: number) { const f = this.flyers[i - this.first]; return f && this.scout(f) ? 'SCOUT' : super.nameOf(i); }
  /** A scout has no warhead. It comes down in the forest. */
  protected harmless(f: Flyer) { if (!this.scout(f)) return false; this.blast(f.pos, 4); this.log.push('A scout drone came down beside the road'); return true; }
  /** Once they know the road, every third missile is for it. */
  protected goal(_b: unknown, n: number) { return this.found && !this.lost && n % 3 === 1 ? 1 : 0; }
  /** Nobody can land on the road any more. */
  get lost() { const p = this.places[1]; return p.hits > p.stands; }
  /** Seconds until you can land at home again, if nowhere else is left. */
  get opens() { return Math.max(0, this.reopens - this.clock); }
  private get spot() { return ROAD.name.toLowerCase(); }

  protected damaged(p: Place) {
    if (p === this.places[0]) { super.damaged(p); return; }
    const s = this.at;
    if (s?.onGround && len(v3(s.pos.x - p.pos.x, 0, s.pos.z - p.pos.z)) < K.danger) { this.stop(s, 'You were still on the road when it was hit'); return; }
    if (p.hits <= p.stands) { this.calls.push({ text: 'The road is hit, but they have cleared a way past the hole. It cannot stand another one', urgent: true }); return; }
    if (this.reopens < Infinity) return;
    this.base = AIRFIELD;
    this.reopens = this.clock + K.reopen;
    this.calls.push({ text: `The road is gone. Half of our own runway will be clear in ${K.reopen} seconds`, urgent: true });
  }
  /** The first missiles come too low for anybody to see them. */
  private hit() {
    this.closed = true;
    this.base = ROAD;
    for (const [x, z] of K.craters) this.crater(v3(x, AIRFIELD.elevation, z), 24);
    this.log.push('The runway at home was hit');
    this.calls.push({ text: `Our runway is hit. Nobody can land here. Use the ${this.spot}, ${Math.round(Math.hypot(ROAD.x, ROAD.z) / 1000)} kilometres north-east`, urgent: true });
  }

  step(s: Flight, dt: number) {
    useBase(this.base);
    super.step(s, dt);
    useBase(this.base);
    if (s.crashed || this.phase === 'done' || this.phase === 'failed') return;
    if (!this.closed && this.reopens === Infinity && !s.onGround && (this.airborne += dt) > K.strike && Math.hypot(s.pos.x, s.pos.z) > K.clear) this.hit();
    if (this.closed && this.opens <= 0) { this.closed = false; this.calls.push({ text: 'Half of the runway is clear. You can land at home', urgent: true }); }
    if (s.onGround && !this.grounded) {
      const road = Math.hypot(s.pos.x - ROAD.x, s.pos.z - ROAD.z) < ROAD.long + 100;
      if (this.closed && !road) { this.stop(s, 'You hit a crater on the closed runway'); return; }
      if (road && this.lost) { this.stop(s, 'You hit a crater in the road'); return; }
      if (road) { this.landings++; this.log.push('Landed on the road'); }
    }
    this.grounded = s.onGround;
    for (const f of this.inbound) {
      if (f.place !== 1) continue;
      if (this.scout(f) && !this.found && dist(f.pos, this.places[1].pos) < K.scout.sight) {
        this.found = true;
        this.log.push('A drone found the road');
        this.calls.push({ text: 'That drone has found the road. Expect missiles there', urgent: true });
      }
      if (!s.onGround || this.warned.has(f.id) || this.arrives(f) > K.warn || dist(s.pos, this.places[1].pos) > ROAD.long) continue;
      this.warned.add(f.id);
      this.calls.push({ text: 'Something is coming for the road. Take off now!', urgent: true });
    }
  }
  /** Where on the runway you may land, for the instructions. */
  private get where() { return this.base === ROAD ? `Land on the road. E steers to ${ROAD.name}, L asks for landing` : this.closed ? `Both runways are closed. Half of ours is clear in ${clock(this.opens)}` : 'Return home and land'; }
  alert(s: Flight): string {
    const f = s.onGround && this.base === ROAD ? this.inbound.find(q => q.place === 1 && this.arrives(q) < K.warn) : null;
    return f ? `It hits the road in ${Math.ceil(this.arrives(f))} s. Take off!` : super.alert(s);
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `No more bombers are coming. ${this.where}`;
    if (this.phase !== 'defend') return '';
    const n = this.coming.length, time = Number.isFinite(this.toLine) ? `The next launches in ${clock(this.toLine)}` : '', scouts = this.inbound.filter(f => this.scout(f));
    if (s.onGround && !s.flown) return `${big(count(n))} Tu-95s are coming${this.rules.waves.length > 1 ? ' in two waves' : ''}. ${time}. Take off and follow STEER`;
    const all = `Bombers still coming: ${n}. ${time}`, missiles = this.danger.filter(f => !this.scout(f));
    if (missiles.length) return `Cruise missiles flying: ${missiles.length}. The first arrives in ${clock(Math.min(...missiles.map(f => this.arrives(f))))}\n${n ? all : this.standing}`;
    if (scouts.length && !this.found) return `${all}\nA drone is looking for the road. Shoot it down before it is there: ${clock(Math.min(...scouts.map(f => this.arrives(f))))}`;
    return `${n ? all : 'No more bombers are coming'}\n${!s.onGround && this.closed && (!this.weapons.full && this.toLine > 150 || !n) ? `${this.where}. The crew there rearms and refuels you` : `One missile hit sends a bomber home. ${this.standing}`}`;
  }
}
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
/** Where the wheels are on the road, for tests and tools. */
export const onRoad = (p: { x: number; z: number }) => { const { along, right } = onStrip(ROAD, p.x, p.z); return Math.abs(along) < ROAD.long && Math.abs(right) < ROAD.wide; };
