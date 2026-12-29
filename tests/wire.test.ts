import type { DataConnection } from 'peerjs';
import { expect, it } from 'vitest';
import { half, join } from '../src/net/wire';

/** One end of a channel, as PeerJS gives it. */
function channel() {
  const on = new Map<string, ((x?: unknown) => void)[]>();
  const c = { open: true, on: (name: string, f: (x?: unknown) => void) => { on.set(name, [...on.get(name) ?? [], f]); }, send: () => {}, close: () => {} };
  return { c: c as unknown as DataConnection, fire: (name: string, x?: unknown) => { for (const f of on.get(name) ?? []) f(x); } };
}
it('loses nothing that arrives before both channels are open', async () => {
  const a = channel(), b = channel(), one = half(a.c), two = half(b.c), heard: string[] = [];
  a.fire('data', 'hello'); a.fire('data', 'task');
  const w = join(one, two, () => {});
  w.onText = t => heard.push(t);
  await Promise.resolve();
  a.fire('data', 'ready'); b.fire('data', 'place'); a.fire('data', new ArrayBuffer(4));
  expect(heard).toEqual(['hello', 'task', 'ready', 'place']);
});
it('says once that the line is gone, and is quiet after closing', () => {
  const a = channel(), b = channel(), w = join(half(a.c), half(b.c), () => {});
  let gone = 0; w.onGone = () => { gone++; w.close(); };
  a.fire('close'); b.fire('close'); b.fire('error');
  expect(gone).toBe(1);
});
