import { type Flight, axes, headingOf } from './flight';
import { len } from './math';
import { approach, signOf } from './nav';
import { atBars, outbound, placeOf } from './parking';
import type { Radio } from './radio';
import { covered } from './shelter';
import { Talkdown } from './talkdown';
import { base, groundHeight, onStrip } from './terrain';

export const TOWER = {
  /** How near you must be to ask for landing, in metres. */
  range: 30000,
  /** Seconds until the tower answers. */
  answer: 2.5,
  /** Below this speed on the ground a landing is over, and the next take-off needs a new permission. */
  slow: 10,
  /** Below this height near the runway you are reminded to ask, even with the wheels up. */
  low: 1200,
};

/** The control tower. You ask with one key; nothing stops you from flying without asking, but it is noticed. */
export class Tower {
  /** What you are allowed to do now. */
  cleared: 'taxi' | 'takeoff' | 'landing' | null = null;
  /** What you did without asking, in words for the flight log. */
  readonly broken: string[] = [];
  granted = 0;
  private asked: { what: 'taxi' | 'takeoff' | 'landing'; wait: number } | null = null;
  private wasDown: boolean | null = null;
  /** Rolling out after a landing: lifting off again before slowing down is still the same landing. */
  private rolling = false;

  /** Leads you in once you are cleared to land. */
  guide: Talkdown | null = null;

  /** `leads`: it talks you down. In training the lesson does that itself. */
  constructor(private radio: Radio, private readonly leads = true) {}

  /** Whether this is the place the tower looks after. Nobody asks permission on a road in the forest while the airfield is your base, or the other way round. */
  private here(s: Flight) { return Math.hypot(s.pos.x - base.x, s.pos.z - base.z) < 6000; }
  /** The one key: on the ground taxiing out of the shelter, or take-off; landing in the air. */
  ask(s: Flight) {
    if (this.asked || s.crashed) return;
    const what = !s.onGround ? 'landing' : outbound(s) && !atBars(s) ? 'taxi' : 'takeoff';
    this.radio.say('YOU', what === 'taxi' ? `${placeOf(s).name.replace('s', 'S').replace('2', 'two').replace('3', 'three')}, ready to taxi` : what === 'takeoff' ? 'Ready for take-off' : this.guide ? 'Say again, please' : 'Coming home, asking to land', false, 0);
    this.asked = { what, wait: TOWER.answer };
  }

  /** You find your own way from here, or take back the question. The permission to land stays. False when there is nothing to stop. */
  stop(s: Flight): boolean {
    if (s.onGround || s.crashed || !this.guide && !(this.leads && this.asked)) return false;
    const led = !!this.guide;
    this.guide = this.asked = null;
    this.radio.drop('TOWER');
    this.radio.say('YOU', led ? 'I find my own way from here' : 'Forget the landing, I stay up here', false, 0);
    this.radio.say('TOWER', this.cleared === 'landing' ? 'Understood. You are still cleared to land' : 'Understood. Call again when you come home', false, 0);
    return true;
  }

  step(s: Flight, dt: number) {
    if (this.wasDown === null) this.wasDown = s.onGround;
    if (this.asked && (this.asked.wait -= dt) <= 0) { const { what } = this.asked; this.asked = null; this.answer(s, what); }
    // Out of the shelter without a word.
    if (outbound(s) && !this.cleared && !covered(s.pos, s.berth)) { this.cleared = 'taxi'; this.complain('taxied'); }
    if (s.onGround && !this.wasDown) {
      if (this.cleared !== 'landing' && this.here(s)) this.complain('landed');
      this.rolling = true;
    } else if (!s.onGround && this.wasDown) {
      if (!this.rolling) {
        if (this.cleared !== 'takeoff' && this.here(s)) this.complain('took off');
        this.cleared = null;
      }
      this.rolling = false;
    }
    if (s.onGround && this.rolling && len(s.vel) < TOWER.slow) { this.rolling = false; if (this.cleared === 'landing') this.cleared = null; }
    this.wasDown = s.onGround;
    this.guide?.step(s);
    if (this.guide?.stage === 'over') { this.guide = null; if (!s.onGround) this.cleared = null; }
  }
  /** What the tower wants from you now, for as long as it leads you. */
  line(s: Flight) { return this.guide?.line(s) ?? ''; }

  private answer(s: Flight, what: 'taxi' | 'takeoff' | 'landing') {
    const say = (t: string) => this.radio.say('TOWER', t, false, 0);
    // You left the ground, or came down, before the answer.
    if (s.crashed || s.onGround !== (what !== 'landing')) return;
    const far = Math.hypot(s.pos.x - base.x, s.pos.z - base.z), heading = headingOf(axes(s.att).fwd), lie = base.lie * 180 / Math.PI, sign = (forward: boolean) => `Runway ${signOf(lie + (forward ? 0 : 180))}`;
    if (what === 'takeoff' && !this.here(s)) { say('There is no tower where you are. Look around, and go'); return; }
    if (what === 'landing' && far > TOWER.range) { say(`You are ${Math.round(far / 1000)} kilometres away. Fly heading ${String(Math.round((Math.atan2(base.x - s.pos.x, s.pos.z - base.z) * 180 / Math.PI + 360) % 360) % 360).padStart(3, '0')}, and ask again within ${TOWER.range / 1000}`); return; }
    if (what === 'landing' && this.guide) { this.guide.repeat(); return; }
    if (this.cleared !== what) this.granted++;
    this.cleared = what;
    if (what === 'taxi') { say('Taxi to runway 36. Stop at the yellow bars and call again'); return; }
    // A take-off made from a landing roll is a new flight, with its own permission.
    if (what === 'takeoff') { this.rolling = false; say(`${sign(Math.cos(heading - base.lie) >= 0)}, cleared for take-off`); }
    else {
      const guide = this.guide = this.leads ? new Talkdown(this.radio, s) : null;
      // Far out the wheels stay up until it asks for them.
      say(`${sign(onStrip(base, s.pos.x, s.pos.z).along <= 0)}, cleared to land${!guide || guide.stage === 'final' ? s.gear ? '' : '. Check your wheels' : '. I lead you in'}`);
    }
  }
  private complain(did: 'taxied' | 'landed' | 'took off') {
    this.broken.push(`${{ taxied: 'Taxied', landed: 'Landed', 'took off': 'Took off' }[did]} without permission`);
    this.radio.say('TOWER', `You ${did} without permission. Ask first next time`, false, 0);
  }

  /** A reminder of the key, only when it is time to ask. */
  hint(s: Flight): string {
    if (this.asked || s.crashed) return '';
    if (outbound(s) && !atBars(s)) return !this.cleared && s.spin >= 1 ? 'Press L to ask the tower for permission to taxi' : '';
    if (s.onGround) return this.here(s) && !this.rolling && this.cleared !== 'takeoff' ? 'Press L to ask the tower for take-off' : '';
    if (this.cleared === 'landing' || !(s.gear || s.pos.y - groundHeight(s.pos.x, s.pos.z) < TOWER.low)) return '';
    return approach(s.pos, headingOf(axes(s.att).fwd)) ? 'Press L to ask the tower for landing' : '';
  }
}
