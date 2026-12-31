export type Voice = 'GUEST' | 'LEAD' | 'TWO' | 'THREE' | 'GROUND' | 'TOWER' | 'YOU' | 'SHIP' | 'BOMBER' | 'TRANSPORT' | 'UGGLA' | 'CARGO' | 'FALK' | 'YAVIR' | 'KALYNA' | 'HAUKKA' | 'KORP' | 'TROOPS' | 'LELEKA' | 'SHERSHEN' | 'PILOT';
export interface Call { from: Voice; text: string; age: number }

/** Seconds until an answer to your own words may come, where no voice reads them. */
const ANSWER = 1.3;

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
  /** Whether a voice is still reading the last call. The next one waits for it, unless it is urgent. */
  busy: (() => boolean) | null = null;
  /** Hears everything that is said, for somebody on another computer. */
  onSay: ((from: Voice, text: string, urgent: boolean) => void) | null = null;
  private queue: { from: Voice; text: string; age: number }[] = [];
  private quiet = 0;
  /** Something urgent waits for nobody. */
  private cut = false;
  private said = new Map<string, number>();
  time = 0;

  /** You are speaking just now. Nobody can talk over that, not even with something urgent: it comes straight after. */
  private get yours() { return this.calls.at(-1)?.from === 'YOU' && (this.quiet > 0 || !!this.busy?.()); }

  /** `urgent` jumps the queue, but not your own words. The same words are not repeated within `again` seconds. */
  say(from: Voice, text: string, urgent = false, again = 12) {
    const last = this.said.get(text);
    if (last !== undefined && this.time - last < again) return;
    this.said.set(text, this.time);
    const call = { from, text, age: 0 };
    this.log.push({ from, text, time: this.time });
    this.onSay?.(from, text, urgent);
    if (this.log.length > 40) this.log.shift();
    if (urgent) { this.queue = from === 'YOU' ? [] : this.queue.filter(c => c.from === 'YOU'); if (!this.yours) this.quiet = 0; this.cut = true; }
    this.queue.push(call);
  }
  /** Takes back what somebody still wanted to say, because it no longer counts. */
  drop(from: Voice) { this.queue = this.queue.filter(c => c.from !== from); }
  step(dt: number) {
    dt /= this.pace;
    this.time += dt;
    this.quiet -= dt;
    for (const c of this.calls) c.age += dt;
    const wait = (!this.cut || this.yours) && !!this.busy?.();
    // What is being read stays on the screen.
    while (this.calls.length && (this.calls[0].age > 6 && !(wait && this.calls.length === 1) || this.calls.length > 2)) this.calls.shift();
    // Old news is not worth hearing. A voice takes longer than the eye, so behind one it grows old more slowly.
    for (const c of this.queue) c.age += wait ? dt / 2 : dt;
    this.queue = this.queue.filter(c => c.age < 9);
    if (this.quiet > 0 || wait || !this.queue.length) return;
    this.cut = false;
    this.calls.push({ ...this.queue.shift()!, age: 0 });
    this.sent++;
    this.quiet = this.calls.at(-1)!.from === 'YOU' ? ANSWER : 2.2;
  }
}
