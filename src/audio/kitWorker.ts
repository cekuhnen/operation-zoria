import { KIT, type Name } from './kit';

/** Calculates the recordings beside the game, so that no picture waits for them, and hands each one over as soon as it is ready. */
for (const name of Object.keys(KIT) as Name[]) {
  const sides = KIT[name].make();
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage({ name, sides }, sides.map(s => s.buffer));
}
self.close();
