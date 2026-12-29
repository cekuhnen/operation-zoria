import type { DataConnection, Peer } from 'peerjs';
import { type Wire, newCode } from './room';

/** Two browsers find each other through the free service of PeerJS and then talk directly. The code is all they need to know. */
const NAME = 'operation-zoria-';
/** Seconds until an attempt counts as failed. */
const PATIENCE = 25;
export interface Door { close(): void }
const PROBLEMS: Record<string, string> = {
  'peer-unavailable': 'There is no flight with this code. Ask your friend for a new one.',
  'browser-incompatible': 'This browser cannot connect to another one.',
};
const problem = (type: string) => PROBLEMS[type] ?? 'The connection service cannot be reached. Check your internet connection and try again.';

/** Hears a channel from its first moment. The other side may speak before both channels are open here, and that must not get lost. */
interface Half { c: DataConnection; early: string[]; hear: ((text: string) => void) | null }
export function half(c: DataConnection): Half {
  const h: Half = { c, early: [], hear: null };
  c.on('data', d => { if (typeof d !== 'string') return; if (h.hear) h.hear(d); else if (h.early.length < 50) h.early.push(d); });
  return h;
}
/** Two channels make one line: one that keeps the order, and one that does not wait for anything that is late. */
export function join(one: Half, two: Half, end: () => void): Wire {
  const sure = one.c, fast = two.c;
  let shut = false;
  const wire: Wire = {
    onText: () => {}, onGone: () => {},
    send: (quick, text) => {
      const c = quick ? fast : sure;
      // A line that cannot keep up gets no more places: only the newest one counts anyway.
      if (shut || !c.open || quick && (c.dataChannel?.bufferedAmount ?? 0) > 60_000) return;
      void c.send(text);
    },
    close: () => { if (shut) return; shut = true; sure.close(); fast.close(); end(); },
  };
  // Whoever gets this line first says who listens, and only then hears what came early.
  queueMicrotask(() => { for (const h of [one, two]) { h.hear = t => { if (!shut) wire.onText(t); }; for (const t of h.early.splice(0)) h.hear(t); } });
  for (const c of [sure, fast]) {
    c.on('close', () => { if (!shut) wire.onGone(); });
    c.on('error', () => { if (!shut) wire.onGone(); });
  }
  return wire;
}
const opened = (c: DataConnection, then: () => void) => { if (c.open) then(); else c.on('open', then); };
async function peer(id?: string): Promise<Peer> {
  const { Peer } = await import('peerjs');
  return id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
}

/** Lead opens a room. The code comes first, and the line as soon as a friend has typed the code. */
export function openRoom(on: { code: (code: string) => void; line: (w: Wire) => void; fail: (why: string) => void }): Door {
  let p: Peer | null = null, shut = false, taken = false, tries = 0, again: ReturnType<typeof setTimeout> | undefined;
  const close = () => { shut = true; clearTimeout(again); p?.destroy(); };
  const fail = (why: string) => { if (shut) return; close(); on.fail(why); };
  const open = async () => {
    const code = newCode(), q = await peer(NAME + code).catch(() => null);
    if (shut) { q?.destroy(); return; }
    if (!q) { fail(problem('')); return; }
    p = q;
    q.on('open', () => { if (!shut && !taken) on.code(code); });
    q.on('error', e => {
      if (e.type === 'unavailable-id' && tries++ < 5) { q.destroy(); void open(); }
      // Once the two are connected, they no longer need the service.
      else if (!taken) fail(problem(e.type));
    });
    // While nobody has come, the service must be able to find this room.
    q.on('disconnected', () => { if (!shut && !taken && !q.destroyed) again = setTimeout(() => { if (!shut && !taken && !q.destroyed) q.reconnect(); }, 2000); });
    const halves = new Map<string, Partial<Record<'sure' | 'fast', Half>>>();
    q.on('connection', c => {
      const { label } = c;
      if (taken || label !== 'sure' && label !== 'fast') { opened(c, () => c.close()); return; }
      const h = halves.get(c.peer) ?? {};
      halves.set(c.peer, h); h[label] = half(c);
      opened(c, () => {
        if (taken || !h.sure?.c.open || !h.fast?.c.open) return;
        taken = true;
        on.line(join(h.sure, h.fast, () => q.destroy()));
      });
    });
  };
  void open();
  return { close: () => { if (!taken) close(); } };
}

/** The second player types the code. */
export function enterRoom(code: string, on: { line: (w: Wire) => void; fail: (why: string) => void }): Door {
  let p: Peer | null = null, done = false;
  const late = setTimeout(() => fail('No connection. Some networks do not allow direct connections. Try another network, for example a phone hotspot.'), PATIENCE * 1000);
  const close = () => { if (done) return; done = true; clearTimeout(late); p?.destroy(); };
  const fail = (why: string) => { if (done) return; close(); on.fail(why); };
  void peer().then(q => {
    if (done) { q.destroy(); return; }
    p = q;
    q.on('error', e => fail(problem(e.type)));
    q.on('open', () => {
      const to = NAME + code, sure = q.connect(to, { label: 'sure', reliable: true, serialization: 'raw' }), fast = q.connect(to, { label: 'fast', reliable: false, serialization: 'raw' }), one = half(sure), two = half(fast);
      const both = () => { if (done || !sure.open || !fast.open) return; done = true; clearTimeout(late); on.line(join(one, two, () => q.destroy())); };
      opened(sure, both); opened(fast, both);
    });
  }).catch(() => fail(problem('')));
  return { close };
}
