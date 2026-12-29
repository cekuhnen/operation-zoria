import { describe, expect, it } from 'vitest';
import { type Farewell, Room, type Shared, type Wire, newCode, readCode } from '../src/net/room';

/** Two rooms with a line between them. Messages wait until `run`. */
function pair(builds = ['a', 'a']) {
  let now = 0;
  const post: (() => void)[] = [], hidden = [false, false], log: string[] = [];
  const wires: Wire[] = [0, 1].map(i => ({ onText: () => {}, onGone: () => {}, close: () => { log.push(`close${i}`); }, send: (_fast, text) => { post.push(() => wires[1 - i].onText(text)); } }));
  const rooms = [0, 1].map(i => new Room(i === 0, wires[i], builds[i], () => now, () => hidden[i]));
  const gone: (Farewell | null)[] = [null, null];
  rooms.forEach((r, i) => { r.onGone = w => { gone[i] = w; }; r.onStart = c => log.push(`start${i} ${c}`); r.onPause = on => log.push(`pause${i} ${on}`); r.onOver = () => log.push(`over${i}`); });
  const run = () => { while (post.length) post.shift()!(); };
  return { lead: rooms[0], two: rooms[1], wires, hidden, log, gone, run, wait: (s: number, who = rooms) => { for (let t = 0; t < s; t++) { now++; for (const r of who) r.beat(); run(); } } };
}
const DUEL: Shared = { kind: 'duel', place: 'carpathians', seed: 7, level: 'pilot', sky: 'day' };

describe('a room for two', () => {
  it('has codes that are easy to read aloud', () => {
    const c = newCode();
    expect(c).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect(readCode(` ${c.slice(0, 3).toLowerCase()}-${c.slice(3)} `)).toBe(c);
    for (const no of ['', 'ABC', 'ABCDE0', 'ABCDEFG', '<b>abc']) expect(readCode(no)).toBeNull();
  });
  it('starts both when both are ready, with the time of the slower crew', () => {
    const p = pair();
    p.lead.choose(DUEL); p.run();
    expect(p.two.task).toEqual(DUEL);
    p.two.setReady(true, 90); p.run();
    expect(p.lead.friendReady).toBe(true);
    expect(p.log).toEqual([]);
    p.lead.setReady(true, 40); p.run();
    expect(p.log).toEqual(['start0 90', 'start1 90']);
    expect([p.lead.flight, p.two.flight, p.lead.flying, p.two.flying, p.two.ready]).toEqual([1, 1, true, true, false]);
  });
  it('tells somebody who comes later what is flown', () => {
    const p = pair(); p.lead.task = DUEL; p.run();
    expect(p.two.task).toEqual(DUEL);
  });
  it('does not mix two versions of the game', () => {
    const p = pair(['a', 'b']); p.run();
    expect(p.gone).toContain('version');
    expect(p.lead.joined || p.two.joined).toBe(false);
  });
  it('pauses for both, and goes on only when both pages are on the screen', () => {
    const p = pair(); p.lead.choose(DUEL); p.lead.setReady(true); p.two.setReady(true); p.run(); p.log.length = 0;
    p.hidden[1] = true; p.two.pause(true); p.run();
    expect(p.lead.paused && p.two.paused).toBe(true);
    expect(p.lead.pause(false)).toBe(false);
    p.hidden[1] = false; p.two.look(); p.run();
    expect(p.lead.pause(false)).toBe(true); p.run();
    expect(p.lead.paused || p.two.paused).toBe(false);
    // Both at once: Lead's word counts, and they agree afterwards.
    p.lead.pause(true); p.two.pause(false); p.run();
    expect(p.lead.paused).toBe(p.two.paused);
  });
  it('notices a silent line, but waits for a page in the background', () => {
    const p = pair(); p.run(); p.wait(60);
    expect(p.gone).toEqual([null, null]);
    p.wait(11, [p.lead]); expect(p.gone[0]).toBeNull();
    p.wait(3, [p.lead]); expect(p.gone[0]).toBe('lost');
    const q = pair(); q.run(); q.hidden[1] = true; q.two.look(); q.run();
    q.wait(60, [q.lead]); expect(q.gone[0]).toBeNull();
    q.wait(100, [q.lead]); expect(q.gone[0]).toBe('lost');
  });
  it('says goodbye, and tells who has landed', () => {
    const p = pair(); p.lead.choose(DUEL); p.lead.setReady(true); p.two.setReady(true); p.run(); p.log.length = 0;
    p.lead.land(); p.run();
    expect(p.log).toEqual(['over1']);
    p.two.land(); p.lead.leave(); p.run();
    expect(p.gone).toEqual([null, 'left']);
  });
  it('takes nothing that is not in order', () => {
    const p = pair(); p.lead.choose(DUEL); p.run();
    const bad = ['', '{', 'null', '7', '{"a":1}', '[]', '["task"]', '["task",["duel","moon",1,"pilot","day"]]', '["task",["raid","lofoten",1,"pilot","day"]]', '["task",["duel","carpathians",-1,"pilot","day"]]', '["task",["duel","__proto__",1,"pilot","day"]]', '["start",1e99,1,"day"]', '["start",2,"x"]', '["wish",true]', '["x",{"a":1}]', `["${'z'.repeat(300000)}"]`];
    for (const t of bad) for (const w of p.wires) expect(() => w.onText(t)).not.toThrow();
    expect(p.two.task).toEqual(DUEL);
    expect(p.log).toEqual([]);
    // The second player cannot choose or start.
    p.wires[0].onText('["task",["geese","lofoten",1,"pilot","day"]]'); p.wires[0].onText('["start",5,1,"day"]');
    expect([p.lead.task, p.lead.flight]).toEqual([DUEL, 0]);
  });
});
