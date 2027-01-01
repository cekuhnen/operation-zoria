import { BorderRaid, type Mark, type Spot, sub } from './border';
import type { Flight } from './flight';
import { type Vec3, len, v3 } from './math';
import type { Building } from './structures';
import { groundHeight } from './terrain';

/** What a full bunker does when it goes up: how far the first explosion hurts you, for how long shells go off, how far that hurts, and the chance that it takes a full neighbour with it. */
export const CHAIN = { first: 520, time: 24, later: 260, reach: 330, spread: 0.4, guns: 220 };

/** `bait`: empty bunkers with a lorry beside them, like the full ones. */
export interface Store { full: number; bait: number }

type Base = abstract new (...args: any[]) => BorderRaid;
/**
 * Rows of earth-covered bunkers, of which only a few are full. Closed doors and lorries give the full ones away. One bomb through the roof sets off everything inside, for half a minute, and sometimes
 * the next bunker too. This goes on top of any raid across the border: put them there with `store`, and call `burn` on every step.
 */
export function withBunkers<B extends Base>(On: B) {
  abstract class Bunkers extends On {
    /** What the ammunition lies in, and what you call it. */
    protected get house(): { what: 'bunker' | 'bay'; name: string; full: string; empty: string } { return { what: 'bunker', name: 'bunker', full: 'Closed doors and crates', empty: 'Open doors and nothing inside' }; }
    protected holds(t: Mark) { return t.what === this.house.what; }
    readonly full = new Set<number>();
    /** Lorries that are being loaded. Scenery: they stand beside bunkers and burn with them. */
    readonly lorries: { by: number; pos: Vec3; heading: number; body: Building }[] = [];
    /** Full bunkers that another one set off. */
    chained = 0;
    private cooking: { pos: Vec3; since: number; next: number }[] = [];
    private fuses: { id: number; at: number }[] = [];
    private boom: Vec3[] = [];

    /** Two rows of them round a place. Returns where something else stands there: metres along the rows, and across. */
    protected store([cx, cz]: Spot, turn: number, r: Store & { bunkers: number }) {
      const sin = Math.sin(turn), cos = Math.cos(turn), columns = r.bunkers / 2, at = (a: number, b: number): Spot => [cx + a * cos - b * sin, cz + a * sin + b * cos];
      // Two rows facing each other across a track.
      for (let i = 0; i < r.bunkers; i++) this.put('bunker', at((i % columns - (columns - 1) / 2) * 170, i < columns ? -110 : 110), turn + (i < columns ? Math.PI : 0), false);
      this.stock(r, 21);
      return at;
    }
    /** Decides which of them are full, and puts the lorries so many metres in front. */
    protected stock(r: Store, ahead: number) {
      const order = this.shuffled(this.targets.filter(t => this.holds(t)).map(t => t.id));
      for (const id of order.slice(0, r.full)) this.full.add(id);
      for (const id of order.slice(0, r.full + r.bait)) {
        const t = this.targets[id], h = t.heading, x = t.pos.x + Math.sin(h) * ahead + Math.cos(h) * 7, z = t.pos.z - Math.cos(h) * ahead + Math.sin(h) * 7;
        const pos = v3(x, groundHeight(x, z), z), heading = h + Math.PI / 2;
        this.lorries.push({ by: id, pos, heading, body: this.structures.lorry(pos, heading, 'cargo', false) });
      }
    }

    protected wanted(t: Mark) { return this.full.has(t.id) && !t.gone; }
    /** Full bunkers still standing. */
    get standing() { return this.targets.filter(t => this.wanted(t)).length; }
    protected label(t: Mark) { return !this.holds(t) || !t.known ? super.label(t) : this.full.has(t.id) ? 'FULL' : 'EMPTY'; }
    protected long(t: Mark) { return !this.holds(t) || !t.known ? super.long(t) : `${this.full.has(t.id) ? 'Full' : 'Empty'} ${this.house.name}`; }
    protected recognise(t: Mark) {
      t.known = true;
      const full = this.full.has(t.id), left = this.targets.filter(q => this.wanted(q) && !q.known).length;
      this.news = full ? `${this.house.full}: this one is full${left ? `. ${left} more to find` : '. You have found them all'}` : `${this.house.empty}: this one is empty`;
      // Go on to the next one, unless this is worth a bomb.
      if (t.id === this.selected && !full) this.picked = false;
    }

    /** What happens after a hit: shells go off for a while, and may take the next bunker along. */
    protected burn(s: Flight) {
      for (const f of this.fuses.splice(0)) {
        if (this.time < f.at) { this.fuses.push(f); continue; }
        const t = this.targets[f.id];
        if (!t.gone) { this.chained++; this.lose(t, 'the explosion beside it'); }
      }
      // Shells go on exploding, fast at first and then slower.
      for (const c of this.cooking) {
        const since = this.time - c.since;
        if (since > CHAIN.time || this.time < c.next) continue;
        c.next = this.time + 0.35 + since / CHAIN.time * 1.8 * (0.5 + this.roll());
        const a = this.roll() * Math.PI * 2, d = this.roll() * 45, x = c.pos.x + Math.sin(a) * d, z = c.pos.z + Math.cos(a) * d, fade = 1 - since / CHAIN.time;
        const p = v3(x, groundHeight(x, z) + 1 + this.roll() * 30 * fade, z);
        this.blast(p, 14 + this.roll() * 40 * fade);
        if (this.roll() < 0.3) this.shockwave(s, p, CHAIN.later);
      }
      this.cooking = this.cooking.filter(c => this.time - c.since <= CHAIN.time);
      this.boom.splice(0).forEach(p => this.shockwave(s, p, CHAIN.first));
    }
    /** Is ammunition still going off? */
    get exploding() { return this.cooking.length > 0; }
    protected after(t: Mark, name: string) {
      if (!this.holds(t)) return super.after(t, name);
      if (!this.full.has(t.id)) { this.wasted++; t.known = true; return `That ${this.house.name} was empty`; }
      t.known = true;
      this.blast(v3(t.pos.x, t.pos.y + 12, t.pos.z), 150);
      this.boom.push({ ...t.pos });
      this.cooking.push({ pos: { ...t.pos }, since: this.time, next: this.time + 0.6 });
      for (const q of this.targets) {
        const d = len(sub(q.pos, t.pos));
        if (q.gone || q === t) continue;
        if (this.full.has(q.id) && d < CHAIN.reach && this.roll() < CHAIN.spread) this.fuses.push({ id: q.id, at: this.time + 4 + this.roll() * 9 });
        else if (q.what === 'gun' && d < CHAIN.guns) this.fuses.push({ id: q.id, at: this.time + 0.5 });
      }
      return this.standing ? `Direct hit. The ammunition is going up. ${this.standing} full left` : `Direct hit. The last full ${this.house.name} is going up. Get away from here`;
    }
    protected fierce(t: Mark) { return this.full.has(t.id); }
  }
  return Bunkers;
}
