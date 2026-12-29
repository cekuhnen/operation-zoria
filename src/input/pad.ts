/** Where the direction pad makes the pilot look. `LookDown` is down at the hands and legs, or behind in a cockpit where that is not possible. */
export type PadLook = 'Ahead' | 'Digit2' | 'Digit3' | 'Digit4' | 'LookDown';
/** How long two directions may take to come or go together, in seconds. */
const TOGETHER = 0.12;

/**
 * Looking around with the direction pad, for as long as it is held. Left and right look to the side, down looks down,
 * and down together with a side looks over that shoulder: first to the side, then on round, as a head turns.
 */
export class PadEyes {
  private shown: PadLook = 'Ahead';
  /** The side the head is turned to: -1 left, 1 right. */
  private side = 0;
  /** Seconds since the last change, and since only one direction of a corner is left. */
  private since = 0;
  private leaving = 0;

  /** What to look at now, if that changed. */
  update(left: boolean, right: boolean, down: boolean, dt: number): PadLook | null {
    this.since += dt;
    const side = Number(right) - Number(left);
    if (side && down) {
      this.leaving = 0;
      // The head looks back over the shoulder it is already turned to.
      if (this.side !== side) return this.look(side > 0 ? 'Digit3' : 'Digit2', side);
      return this.since < TOGETHER ? null : this.look('Digit4', side);
    }
    // Letting go of a corner, one direction always ends a little before the other.
    if ((side || down) && this.shown === 'Digit4' && (this.leaving += dt) < TOGETHER) return null;
    return this.look(side ? side > 0 ? 'Digit3' : 'Digit2' : down ? 'LookDown' : 'Ahead', side);
  }
  private look(to: PadLook, side: number): PadLook | null {
    this.side = side;
    if (to === this.shown) return null;
    this.shown = to; this.since = this.leaving = 0;
    return to;
  }
}
