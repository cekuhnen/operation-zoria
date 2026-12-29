export type Voice = 'GUEST' | 'LEAD' | 'TWO' | 'THREE' | 'GROUND' | 'TOWER' | 'YOU' | 'SHIP' | 'BOMBER' | 'TRANSPORT' | 'FALK' | 'YAVIR' | 'KALYNA' | 'HAUKKA' | 'KORP' | 'TROOPS' | 'LELEKA' | 'SHERSHEN' | 'PILOT';
export interface Call { from: Voice; text: string; age: number }

/** Short radio calls, one at a time, so they never talk over each other or fill the screen. */
export class Radio {
  /** The latest calls, oldest first. */
  readonly calls: Call[] = [];
  /** Everything that was said, oldest first, also what something urgent cut short. */
  readonly log: { from: Voice; text: string; time: number }[] = [];
  /** Rises by one with each call that goes out, for the click of the radio. */
  sent = 0;
  /** How much faster than normal the game runs. Calls stay on the screen just as long. */
  pace = 1;
  /** Hears everything that is said, for somebody on another computer. */
  onSay: ((from: Voice, text: string, urgent: boolean) => void) | null = null;
  private queue: { from: Voice; text: string; age: number }[] = [];
  private quiet = 0;
  private said = new Map<string, number>();
  time = 0;

  /** `urgent` jumps the queue. The same words are not repeated within `again` seconds. */
  say(from: Voice, text: string, urgent = false, again = 12) {
    const last = this.said.get(text);
    if (last !== undefined && this.time - last < again) return;
    this.said.set(text, this.time);
    const call = { from, text, age: 0 };
    this.log.push({ from, text, time: this.time });
    this.onSay?.(from, text, urgent);
    if (this.log.length > 40) this.log.shift();
    if (urgent) { this.queue = []; this.quiet = 0; }
    this.queue.push(call);
  }
  step(dt: number) {
    dt /= this.pace;
    this.time += dt;
    this.quiet -= dt;
    for (const c of this.calls) c.age += dt;
    while (this.calls.length && (this.calls[0].age > 6 || this.calls.length > 2)) this.calls.shift();
    // Old news is not worth hearing.
    for (const c of this.queue) c.age += dt;
    this.queue = this.queue.filter(c => c.age < 9);
    if (this.quiet > 0 || !this.queue.length) return;
    this.calls.push({ ...this.queue.shift()!, age: 0 });
    this.sent++;
    this.quiet = 2.2;
  }
}
