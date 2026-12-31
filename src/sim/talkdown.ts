import { type Flight, axes, headingOf, running } from './flight';
import { clamp, len } from './math';
import { signOf, wrap180 } from './nav';
import type { Radio } from './radio';
import { AIRFIELD, type Strip, base, groundHeight, onStrip } from './terrain';

const DEG = 180 / Math.PI, KT = 1.944, FT = 3.281, SLOPE = Math.tan(3 / DEG);
/**
 * How the tower leads you in. `u` is metres before the point where the wheels should touch, along the way in; `r` is metres to the right of the line.
 * If you are too near you first fly out beside the runway, then turn in and join the line, and come down on it.
 */
export const TALK = {
  /** How far to the side you fly out, and how much further out than the joining point. */ side: 4000, beyond: 1500,
  /** The line is joined this far before the point where the way down begins at your height, and never further out than this. */ before: 500, join: 16500, /** Nearer than this and still beside the line: out once more. */ missed: 8500,
  /** The line is followed within this distance. */ line: 17500,
  /** Height above the runway until the way down begins, and what must stay free above hills, in metres. */ height: 690, clear: 230,
  /** Metres before touchdown at which the wheels come down. */ wheels: 10000,
  /** Knots: far away, near, joining the line, and at the end with an empty jet. */ speed: { far: 300, near: 250, join: 200, final: 150, most: 170 },
  /** Metres before touchdown at which it must look right, and what is not right any more: degrees to the side, degrees too high, knots too fast. */
  decide: 1500, off: { across: 3.5, above: 2.2, speed: 45 },
  /** Metres above the runway at which you raise the nose. */ flare: 22,
  /** Seconds between two calls, and until an order that you do not follow is repeated. Each time it waits twice as long. */ gap: 4.5, again: 14,
  /** Further away than this it lets you go, in metres. */ leave: 45000,
};
const T = TALK;
const three = (deg: number) => String((Math.round(deg) % 360 + 360) % 360).padStart(3, '0');
const feet = (n: number) => n.toLocaleString('en-US');

/** What the tower wants now, in the units of your displays. No height on the way down: there the path counts. */
export interface Orders { heading: number; height: number | null; speed: number; wheels: boolean }
type Stage = 'out' | 'in' | 'final' | 'around' | 'over';

/** The tower talks you down to the runway: heading, height, speed and wheels, one short call at a time. */
export class Talkdown {
  stage: Stage = 'out';
  orders: Orders = { heading: 0, height: null, speed: T.speed.near, wheels: false };
  /** Times it sent you around. */ rounds = 0;
  /** Towards the runway from this end: 1 along the way it points, -1 against it. */ private end = 1;
  private strip: Strip = base;
  /** The side on which you fly out. */ private side = 1;
  private planned = -9;
  private lowered = 0;
  private raised = false;
  private last = -9;
  private told = new Map<string, { value: string; at: number; times: number }>();
  private marks: number[] = [];
  private down = false;
  private flared = false;
  private shown = { at: -9, text: '' };

  constructor(private readonly radio: Radio, s: Flight) { this.begin(s); }

  private begin(s: Flight) {
    this.strip = base;
    this.end = onStrip(base, s.pos.x, s.pos.z).along <= 0 ? 1 : -1;
    this.start(s);
  }
  /** Which way to go from here. */
  private start(s: Flight) {
    const { u, r } = this.at(s);
    this.side = Math.sign(r) || 1;
    this.stage = this.lined(s) ? 'final' : u > 10500 ? 'in' : 'out';
    this.told.clear(); this.down = this.flared = false; this.planned = -9;
    this.marks = [8000, 5000, 3000].filter(m => m < u - 800);
    this.plan(s);
  }

  /** Degrees. */
  private get runway() { return ((this.strip.lie + (this.end > 0 ? 0 : Math.PI)) * DEG + 360) % 360; }
  get sign() { return signOf(this.runway); }
  private at({ pos }: Pick<Flight, 'pos'>) {
    const { along, right } = onStrip(this.strip, pos.x, pos.z);
    return { u: -along * this.end - (this.strip.halfLength - 300), r: right * this.end };
  }
  /** Height of the ground at a point beside the way in. */
  private ground(u: number, r: number) {
    const a = -(u + this.strip.halfLength - 300) * this.end, q = r * this.end, sin = Math.sin(this.strip.lie), cos = Math.cos(this.strip.lie);
    return groundHeight(this.strip.x + sin * a + cos * q, this.strip.z - cos * a + sin * q);
  }
  /** Off the line and off the way down, in degrees, positive to the right and too high. */
  private beam(s: Flight) {
    const { u, r } = this.at(s), d = Math.max(u, 1);
    return { u, r, across: Math.atan2(r, d) * DEG, above: Math.atan2(this.high(s), d) * DEG - 3 };
  }
  /** Metres before touchdown at which the line is joined: from below the way down, never from above it. */
  private get join() { return Math.min(T.join, ((this.orders.height ?? this.level()) / FT - this.strip.elevation) / SLOPE + T.before); }
  private high(s: Flight) { return s.pos.y - this.strip.elevation - 2.4; }
  /** Already pointing at the runway, near the line. */
  private lined(s: Flight) {
    const { u, across, above } = this.beam(s);
    return u > 400 && u < T.line && (above < 5 || u > 9000) && Math.abs(across) < 6 && Math.abs(wrap180(this.course(s) - this.runway)) < 35;
  }
  /** The way it flies over the ground. */
  private course(s: Flight) { return Math.hypot(s.vel.x, s.vel.z) > 20 ? headingOf(s.vel) * DEG : headingOf(axes(s.att).fwd) * DEG; }
  /** The speed for the way down. A heavy jet needs more. */
  private slow(s: Flight) { return clamp(Math.round(T.speed.final * Math.sqrt(s.load?.mass ?? 1) / 5) * 5, T.speed.final, T.speed.most); }

  /** Moves from one part of the way to the next, and works out the orders for it. */
  private plan(s: Flight) {
    const { u, r, across } = this.beam(s), v = len(s.vel), now = this.radio.time, was = this.stage;
    // Whoever lines up with the other end may land there.
    if (this.stage !== 'final' && this.stage !== 'around') {
      this.end = -this.end;
      if (this.lined(s) && this.at(s).u < 11000 && Math.abs(this.beam(s).across) < 3 && s.gear) { this.start(s); return; }
      this.end = -this.end;
    }
    if (this.stage === 'out' && u > this.join + T.before) this.stage = 'in';
    else if (this.stage === 'in' && u < T.missed && Math.abs(r) > 1500) { this.stage = 'out'; this.side = Math.sign(r) || 1; }
    else if (this.stage === 'around' && this.high(s) > 300) { this.stage = 'out'; this.side = Math.sign(r) || 1; }
    if (this.stage === 'out' || this.stage === 'in') {
      // The turn onto the line has to begin before the line.
      const angle = Math.abs(wrap180(this.course(s) - this.runway)) / DEG, lead = 150 + v * 2 + v * v / 7 * (1 - Math.cos(Math.min(angle, 1.6)));
      if (this.lined(s) || this.stage === 'in' && u > 3000 && u < T.line && Math.abs(r) < lead) this.stage = 'final';
    } else if (this.stage === 'final' && Math.abs(across) > 14 && Math.abs(r) > 2500) this.stage = u > T.missed ? 'in' : 'out';
    if (was !== this.stage) { this.planned = -9; if (this.stage === 'out' || this.stage === 'final') this.marks = [8000, 5000, 3000].filter(m => m < u - 800 || this.stage === 'out'); }

    const o = this.orders, way = (du: number, dr: number) => this.runway + Math.atan2(dr, -du) * DEG;
    if (this.stage === 'final' || this.stage === 'around') {
      o.heading = this.stage === 'around' ? this.runway : this.runway - clamp(Math.atan2(r, clamp(u * 0.35, 700, 2500)) * DEG, -30, 30);
      o.height = this.stage === 'around' ? this.level() : null;
      o.wheels = this.stage === 'final' && u < T.wheels;
      o.speed = this.stage === 'around' ? T.speed.near : u < T.wheels ? this.slow(s) : T.speed.join;
      return;
    }
    const goal = this.stage === 'out' ? { u: this.join + T.beyond, r: this.side * T.side } : { u: clamp(u - Math.abs(r) * 0.6, this.join, this.join + T.beyond), r: 0 };
    const want = way(goal.u - u, goal.r - r), far = Math.hypot(goal.u - u, goal.r - r);
    // A new heading only when it makes a difference, in steps of five degrees.
    if (this.planned < 0 || Math.abs(wrap180(want - o.heading)) > 7) o.heading = (Math.round(want / 5) * 5 + 360) % 360;
    const speed = far > 18000 ? T.speed.far : this.stage === 'in' && far < 5000 ? T.speed.join : T.speed.near;
    // Within one part of the way it only ever gets slower.
    o.speed = this.planned < 0 ? speed : Math.min(o.speed, speed);
    o.wheels = false;
    if (now - this.planned > 3) {
      let top = -Infinity;
      for (let k = 0; k <= 1; k += 0.02) top = Math.max(top, this.ground(u + (goal.u - u) * k, r + (goal.r - r) * k), this.stage === 'out' ? this.ground(goal.u + (this.join - goal.u) * k, goal.r * (1 - k)) : -Infinity);
      const safe = Math.max(this.level(), Math.ceil((top + T.clear) * FT / 500) * 500);
      if (o.height === null || this.planned < 0) { o.height = safe; this.lowered = now; this.raised = false; }
      // Up at once. Down step by step, and not again once a hill has sent you up.
      else if (safe > o.height) { o.height = safe; this.raised = true; }
      else if (safe < o.height && !this.raised && now - this.lowered > 15) { o.height = safe; this.lowered = now; }
      this.planned = now;
    }
  }
  /** Feet a minute that keep you on the way down at this speed. */
  private fall(speed: number) { return Math.round(SLOPE * speed * FT * 60 / 100) * 100; }
  private level() { return Math.floor((this.strip.elevation + T.height) * FT / 500) * 500; }

  /** One step. Says at most one thing at a time. */
  step(s: Flight) {
    if (this.stage === 'over') return;
    const say = (t: string, urgent = false) => { this.radio.say('TOWER', t, urgent, 0); this.last = this.radio.time; };
    if (s.crashed) { this.stage = 'over'; return; }
    if (s.onGround) {
      if (this.stage === 'final') say(this.strip === AIRFIELD ? 'You are down. Brake, then roll to the yellow line' : 'You are down. Brake hard, the road is short');
      this.stage = 'over';
      return;
    }
    if (Math.hypot(s.pos.x - base.x, s.pos.z - base.z) > T.leave) { say('You are leaving us. Call again when you come back'); this.stage = 'over'; return; }
    // The mission has moved your base.
    if (this.strip !== base) { this.begin(s); say(`You land on runway ${this.sign} now. I guide you there`); return; }
    this.plan(s);
    if (this.stage === 'final') this.final(s, say); else this.lead(s, say);
  }

  /** Whether to give an order now: it is new, or you do not follow it. */
  private due(key: string, value: string, wrong: boolean, small = false) {
    const t = this.told.get(key), now = this.radio.time;
    if (!t || t.value !== value && !small) return true;
    if (!wrong) { t.times = 0; t.at = now; return false; }
    return now - t.at > T.again * 2 ** t.times;
  }
  private give(key: string, value: string) { const t = this.told.get(key); this.told.set(key, { value, at: this.radio.time, times: t?.value === value ? t.times + 1 : 0 }); }

  private lead(s: Flight, say: (t: string, urgent?: boolean) => void) {
    // While somebody is being heard an order would only wait, and be wrong by the time it is said.
    if (this.radio.time - this.last < T.gap || this.radio.busy?.()) return;
    const o = this.orders, kt = len(s.vel) * KT, ft = s.pos.y * FT, turn = wrap180(o.heading - this.course(s)), up = o.height! - ft, words: string[] = [];
    // Already on the way there counts as following.
    const turning = Math.sign(-axes(s.att).right.y) === Math.sign(turn) && Math.abs(axes(s.att).right.y) > 0.15, climbing = s.vel.y * Math.sign(up) > 2;
    const give = (key: string, value: string, text: string, wrong: boolean, small = false) => { if (words.length < 2 && this.due(key, value, wrong, small)) { this.give(key, value); words.push(text); } };
    // The steering mark shows every small change. It is only said when it is worth a turn.
    const was = this.told.get('heading'), small = !!was && (Math.abs(turn) < 8 || Math.abs(wrap180(+was.value - o.heading)) < 14);
    if (this.stage !== 'around') give('heading', three(o.heading), Math.abs(turn) < 8 ? `Keep heading ${three(o.heading)}` : `Turn ${turn < 0 ? 'left' : 'right'}, heading ${three(o.heading)}`, Math.abs(turn) > 20 && !turning, small);
    give('height', String(o.height), `${Math.abs(up) < 300 ? 'Stay at' : up > 0 ? 'Climb to' : 'Come down to'} ${feet(o.height!)} feet`, Math.abs(up) > 500 && !climbing);
    give('speed', String(o.speed), `${kt > o.speed + 15 ? 'Slow down to' : kt < o.speed - 40 ? 'Speed up to' : 'Speed'} ${o.speed} knots`, kt > o.speed + 60);
    if (words.length < 2 && s.gear && kt > 220 && this.due('wheels', 'up', true)) { this.give('wheels', 'up'); words.push('Your wheels are still down'); }
    if (words.length) say(words.join('. '));
  }

  /** What is wrong on the way down, the most important first. */
  private faults(s: Flight): { key: string; text: string; urgent?: boolean }[] {
    const { u, r, across, above } = this.beam(s), kt = len(s.vel) * KT, want = this.orders.speed, sink = -s.vel.y, path = SLOPE * len(s.vel), power = running(s), list: { key: string; text: string; urgent?: boolean }[] = [];
    if (kt < want - 15) list.push({ key: 'slow', text: power ? 'Too slow. More power' : 'Too slow. Lower the nose', urgent: true });
    if (u < T.wheels && !s.gear) list.push({ key: 'wheels', text: u < 4000 ? 'Your wheels are up! Lower them now' : `Wheels down now, then ${want} knots`, urgent: u < 4000 });
    // Below the path is right as long as you keep the height at which you came.
    if (above < -0.7 && sink > path * 0.6 && this.high(s) < this.level() / FT - this.strip.elevation - 60) list.push({ key: 'low', text: 'Too low. Hold your height', urgent: above < -1.2 });
    const turn = wrap180(this.orders.heading - this.course(s)), joined = this.told.get('line');
    // It takes a moment to turn onto the line.
    if (joined && this.radio.time - joined.at > 12 && Math.abs(across) > 1 && Math.abs(r) > 25 && Math.abs(turn) > 4) list.push({ key: 'side', text: `Come ${turn < 0 ? 'left' : 'right'}${Math.abs(turn) > 15 ? `, heading ${three(this.orders.heading)}` : ' a little'}` });
    // Back on the path within half a minute or so.
    const need = path + Math.tan(above / DEG) * u / 30;
    if (above > 0.6 && sink < need * 0.85) list.push({ key: 'high', text: `Too high. Come down at ${feet(Math.min(2000, Math.round(need * FT * 60 / 100) * 100))} feet a minute` });
    if (kt > want + 20) list.push({ key: 'fast', text: `Slow down to ${want} knots${this.down && want < T.speed.join ? `, and ${feet(this.fall(want / KT))} feet a minute` : ''}` });
    return list;
  }

  private final(s: Flight, say: (t: string, urgent?: boolean) => void) {
    const { u, r, across, above } = this.beam(s), kt = len(s.vel) * KT, high = this.high(s), now = this.radio.time;
    if (running(s)) {
      const bad = u < T.decide && u > 250 && high > T.flare && (s.wheels < 1 && (!s.gear || u < 500) ? 'Your wheels are not down' : Math.abs(across) > T.off.across && Math.abs(r) > 60 ? 'You are not in line' : above > T.off.above && high > 60 ? 'You are too high' : kt > this.orders.speed + T.off.speed ? 'You are too fast' : '');
      const past = u < -1500 ? 'You are past the middle of the runway' : '';
      if (bad || past) {
        this.stage = 'around'; this.rounds++; this.told.clear(); this.plan(s);
        say(`${bad || past}. Go around: full power, climb, wheels up`, true);
        return;
      }
    }
    if (high < T.flare && !this.flared && u < 900) { this.flared = true; if (s.vel.y < -1.5) say('Nose up a little, and let it settle', true); return; }
    // Close to the ground nobody wants to listen.
    if (high < 45) return;
    const faults = this.faults(s), first = faults[0];
    for (const [key, t] of this.told) if (key !== 'line' && !faults.some(f => f.key === key) && now - t.at > 6) this.told.delete(key);
    if (first?.urgent && now - this.last > 3 && this.due(first.key, '', true)) { this.give(first.key, ''); say(first.text, true); return; }
    if (now - this.last < T.gap || this.radio.busy?.()) return;
    if (!this.told.has('line')) { this.give('line', ''); if (Math.abs(across) > 1 || Math.abs(wrap180(this.course(s) - this.runway)) > 8) { say(`Turn ${wrap180(this.orders.heading - this.course(s)) < 0 ? 'left' : 'right'} onto the runway, heading ${three(this.runway)}`); return; } }
    if (!this.down && above > -0.25) { this.down = true; say(`Start down now, ${feet(this.fall(len(s.vel)))} feet a minute`); return; }
    const f = faults.find(q => this.due(q.key, '', true));
    if (f) { this.give(f.key, ''); say(f.text); return; }
    if (this.marks.length && u < this.marks[0]) {
      while (this.marks.length && u < this.marks[0]) this.marks.shift();
      say(`${Math.max(1, Math.round(u / 1000))} kilometres. ${faults.length ? faults[0].text : 'You are in line, keep it so'}`);
    }
  }

  /** Everything again, for somebody who did not hear it. */
  repeat() { this.told.clear(); this.last = -9; }

  /** The heading to fly now in degrees, for the steering mark, until the line leads you. */
  get heading() { return this.stage === 'over' ? null : (this.orders.heading + 360) % 360; }

  /** The orders in one line that stays, because the calls go. */
  line(s: Flight): string {
    if (this.stage === 'over') return '';
    const now = this.radio.time;
    if (now >= this.shown.at && now - this.shown.at < 0.7) return this.shown.text;
    const o = this.orders;
    let text: string;
    if (this.stage === 'final') {
      const { u } = this.beam(s), faults = this.high(s) < 45 ? [] : this.faults(s).slice(0, 2);
      text = `TOWER: runway ${this.sign}, ${Math.max(0, u / 1000).toFixed(1)} km, ${o.speed} knots\n${faults.map(f => f.text).join('\n') || (this.flared || this.high(s) < 45 ? 'Nose up a little just above the runway' : this.down ? 'Good. Keep it so' : 'Good. Keep your height for now')}`;
    } else if (this.stage === 'around') text = `TOWER: go around\nFull power, climb to ${feet(o.height!)} feet${s.gear ? ', wheels up' : ''}`;
    else text = `TOWER: heading ${three(o.heading)}\n${feet(o.height!)} feet, ${o.speed} knots, wheels up`;
    this.shown = { at: now, text };
    return text;
  }
}
