import { type Edge, big, clock, count } from './border';
import type { Flight } from './flight';
import { Heavies } from './heavies';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { v3 } from './math';
import { HAUKKA } from './pair';
import { REGIONS, groundHeight } from './terrain';

/** `drones` and `decoys` come first, then `cruise` missiles, then `bombers` with `carry` missiles each. `line`: seconds until the bombers launch. `foes`: fighters beside them. */
export const NIGHT_LEVELS: Record<Level, { drones: number; decoys: number; cruise: number; bombers: number; carry: number; line: number; airfield: number; station: number; battery: number; flares: number; foes: number }> = {
  cadet: { drones: 4, decoys: 2, cruise: 3, bombers: 2, carry: 2, line: 900, airfield: 2, station: 1, battery: 2, flares: 0.12, foes: 1 },
  pilot: { drones: 7, decoys: 4, cruise: 4, bombers: 3, carry: 3, line: 840, airfield: 1, station: 1, battery: 2, flares: 0.2, foes: 2 },
  veteran: { drones: 7, decoys: 4, cruise: 4, bombers: 3, carry: 3, line: 830, airfield: 1, station: 1, battery: 3, flares: 0.3, foes: 3 },
};
/** Tonight they send their best: for a veteran these fighters aim, shoot and use flares a little better than elsewhere. */
const BEST = { hurt: 1.5, aim: 0.006, flare: 0.8 };
export const nightRules = (level: Level, edge?: Pick<Edge, 'bombers'>) => { const r = NIGHT_LEVELS[level]; return { ...r, bombers: Heavies.fewer([r.bombers], edge)[0] }; };
export const NIGHT = {
  /** Everything comes from the usual side, this many degrees apart at most. */ spread: 30,
  /** Seconds from the alarm until the first drone and the first cruise missile arrive, seconds between two of them, and how long before that they are reported. */
  drones: { arrive: 400, gap: 14, fan: 34 }, cruise: { arrive: 560, gap: 11, told: 150 },
  /** The bombers are reported this many seconds before they launch. */ told: 300,
  line: 45000, height: 6500, meet: 26000,
  goal: { x: 420, z: 300 }, battery: { x: -650, z: 900 },
  /** An invented radar station on a real hill. */ station: { x: 9200, z: -7200 },
  /** How much more rarely the ground can tell where things are once the radar station is gone. */ blind: 6,
};

/**
 * One night with everything at once: drones with decoys among them, then cruise missiles, then bombers. There is time to land and rearm
 * in between, but not to stop everything. The situation is invented.
 */
export class LongNight extends Heavies {
  readonly rules: ReturnType<typeof nightRules>;
  /** What has been announced: 1 drones, 2 cruise missiles, 3 bombers. */ stage = 0;
  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Pick<Edge, 'bombers' | 'jets'> = {}) {
    super(seed, load, level, NIGHT_LEVELS[level].foes);
    if (level === 'veteran') this.skill = { ...this.skill, ...BEST };
    const r = this.rules = nightRules(level, edge), K = NIGHT, D = Math.PI / 180, from = REGIONS.lapland.visitors!.from, bearing = (from + this.roll() * K.spread) * D;
    const at = (q: { x: number; z: number }) => v3(q.x, groundHeight(q.x, q.z), q.z);
    this.lures = r.flares;
    this.places.push({ name: 'airfield', pos: at(K.goal), hits: 0, stands: r.airfield, vital: true }, { name: 'radar station', pos: at(K.station), hits: 0, stands: r.station, vital: false });
    this.battery = { pos: at(K.battery), left: r.battery, ready: 0 };
    this.muster([{ bombers: r.bombers, time: r.line }], { bearing, line: K.line, height: K.height, carry: r.carry, shown: K.told });
    // Decoys fly among the drones, so that nobody can tell which is which from their order.
    const kinds = [...Array<'drone'>(r.drones).fill('drone'), ...Array<'decoy'>(r.decoys).fill('decoy')];
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(this.roll() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    const launch = (what: 'drone' | 'decoy' | 'cruise', place: number, seconds: number, speed: number, height: number, told: number) => {
      const p = this.places[place].pos, a = bearing + (this.roll() - 0.5) * K.drones.fan * D, d = speed * (seconds - told), x = p.x + Math.sin(a) * d, z = p.z - Math.cos(a) * d;
      this.send(what, v3(x, Math.max(0, groundHeight(x, z)) + height, z), v3(-Math.sin(a) * speed, 0, Math.cos(a) * speed), place, told);
    };
    kinds.forEach((what, i) => launch(what, i % 3 === 1 ? 1 : 0, K.drones.arrive + i * K.drones.gap, 50, 150, 0));
    for (let i = 0; i < r.cruise; i++) launch('cruise', i % 3 === 1 ? 1 : 0, K.cruise.arrive + i * K.cruise.gap, 195, 90, K.cruise.arrive - K.cruise.told);
    const meet = v3(-this.course.x * K.meet, 5200, -this.course.z * K.meet);
    this.join(HAUKKA, meet, v3(0.55, 0, -0.84), r.line - 170, edge);
    this.number(this.flyers.length + r.bombers * r.carry);
    this.selected = this.first;
  }
  /** Half of what the bombers launch is for the airfield, more if the radar station is gone. */
  protected goal(_b: unknown, n: number) { return n % 2 && this.places[1].hits <= this.places[1].stands ? 1 : 0; }
  /** Without the radar station nobody on the ground sees far. */
  get dark() { const p = this.places?.[1]; return !!p && p.hits > p.stands; }
  protected refresh(dt: number) { super.refresh(this.dark && Number.isFinite(dt) ? dt / NIGHT.blind : dt); }
  protected get awaited() { return this.stage >= 3 && !this.danger.length && super.awaited; }
  protected get later() { return super.later || !this.reported(0); }

  step(s: Flight, dt: number) {
    super.step(s, dt);
    const stage = this.reported(0) ? 3 : this.clock >= NIGHT.cruise.arrive - NIGHT.cruise.told ? 2 : 1;
    if (stage === this.stage || this.phase !== 'defend') return;
    this.stage = stage;
    if (stage === 2) this.calls.push({ text: `${big(count(this.rules.cruise))} cruise missiles, coming in low from the east`, urgent: true });
    if (stage === 3 && this.coming.length) this.calls.push({ text: `${big(count(this.coming.length))} Tu-95${this.coming.length > 1 ? 's' : ''} on their way with fighters. Launch in ${clock(this.toLine)}`, urgent: true });
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The night is over. Return home and land';
    if (this.phase !== 'defend') return '';
    const now = this.flight;
    if (s.onGround && !s.flown) return `${now}. Some are decoys. Take off and follow STEER`;
    const bombers = this.stage >= 3 && this.coming.length ? `Bombers coming: ${this.coming.length}. The first launches in ${clock(this.toLine)}` : '';
    if (now) return `${now}${bombers ? `. ${bombers}` : ''}\n${this.standing}`;
    if (bombers) return `${bombers}\n${this.awaited ? this.joining : 'One missile hit sends a bomber home'}`;
    const next = (this.stage < 2 ? NIGHT.cruise.arrive - NIGHT.cruise.told : this.told[0]) - this.clock;
    return `The sky is quiet for now. Expect more within ${clock(next)}\nUse the time: land and rearm`;
  }
}
