/** Whether a small copy of a picture shows nothing: see-through somewhere, or one plain colour all over. A display in use never looks like that. */
export function blank(d: ArrayLike<number>, spread = 6) {
  const low = [255, 255, 255], high = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) return true;
    for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], d[i + k]); high[k] = Math.max(high[k], d[i + k]); }
  }
  return high.every((h, k) => h - low[k] < spread);
}

/** What was found empty: the map under everything, the display as it is painted, or only its picture on the screen. */
export type Fault = 'map' | 'display' | 'screen';
/** Looks after the displays: how often to look, and what was found. After a fault that comes back at once it waits longer, so that repairs never slow the game down. */
export class Watch {
  readonly found: Record<Fault, number> = { map: 0, display: 0, screen: 0 };
  private wait = 2; private next = 2;
  /** Time to look again? `dt` is in seconds. */
  due(dt: number) { this.next -= dt; return this.next <= 0; }
  /** Tell what the look has shown. */
  saw(f: Fault | null) { if (f) this.found[f]++; this.next = this.wait; this.wait = f ? Math.min(30, this.wait * 2) : 2; }
}
