/**
 * Whether the computer has time for something extra. Pictures are also late for a while when the game lies behind
 * another window, so what was dropped comes back by itself. If it soon proves too much again, it is dropped sooner,
 * and the next try waits twice as long.
 */
export class Leisure {
  /** There is time: draw everything. */
  full = true;
  private late = 0;
  private calm = 0;
  /** How long everything has been drawn since the last try. The start of the game is not one. */
  private held = 10;
  private wait: number;
  /** `patience` is how many seconds of late pictures it takes to drop the extra, `first` how many smooth ones to try it again. */
  constructor(private patience: number, private first: number) { this.wait = first; }
  /** `dt` is how long the last picture took, in seconds. */
  step(dt: number) {
    const slow = dt > 1 / 38;
    if (this.full) {
      this.held += dt;
      this.late = slow ? this.late + dt : Math.max(0, this.late - dt * 2);
      const trial = this.held < 10;
      if (this.late > (trial ? Math.min(2, this.patience) : this.patience)) { this.wait = trial ? Math.min(300, this.wait * 2) : this.first; this.full = false; this.calm = 0; }
    } else {
      this.calm = slow ? Math.max(0, this.calm - dt * 4) : this.calm + dt;
      if (this.calm > this.wait) { this.full = true; this.late = this.held = 0; }
    }
  }
}
