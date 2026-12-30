import { describe, expect, it } from 'vitest';
import { MAX_PILOTS, PilotLog, type Result, readBackup, together } from '../src/sim/pilots';

const flight = (day: number, score = 500): Result => ({ kind: 'duel', seed: day, level: 'pilot', success: true, score, grade: 'Good', seconds: 300, date: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`, note: '', drones: 0 });
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
/** Through the file and back, as on another device. */
const carry = (log: PilotLog, lessons: string[] = []) => { const b = readBackup(JSON.stringify(log.backup(lessons))); if (typeof b === 'string') throw new Error(b); return b; };

describe('a backup of the pilots', () => {
  it('brings pilots, flights and campaigns to an empty device, and they are saved there', () => {
    const mac = new PilotLog(store()); mac.create('Freya', 'veteran'); mac.add(flight(3)); mac.startCampaign('north');
    const s = store(), pad = new PilotLog(s), b = carry(mac, ['flying']);
    expect(pad.restore(b)).toEqual({ added: ['Freya'], updated: [], left: [] }); expect(b.lessons).toEqual(['flying']);
    expect(new PilotLog(s).current).toEqual(mac.current);
  });
  it('joins the flights of both devices, each once, in the order they were flown', () => {
    const mac = new PilotLog(null); mac.create('Freya', 'pilot'); mac.add(flight(3));
    const pad = new PilotLog(null); pad.restore(carry(mac));
    mac.add(flight(9)); pad.add(flight(5));
    expect(pad.restore(carry(mac))).toEqual({ added: [], updated: ['Freya'], left: [] });
    expect(pad.current!.results.map(r => r.seed)).toEqual([3, 5, 9]);
    pad.restore(carry(mac)); expect(pad.current!.results).toHaveLength(3);
  });
  it('never puts an old backup in place of newer progress', () => {
    const log = new PilotLog(null); log.create('Freya', 'pilot'); log.startCampaign('valley'); log.add(flight(3));
    const old = carry(log); log.startCampaign('valley'); log.add(flight(8)); log.setLevel('veteran');
    const now = log.campaign('valley')!.id; log.restore(old);
    expect(log.campaign('valley')!.id).toBe(now); expect(log.current!.level).toBe('veteran'); expect(log.current!.results).toHaveLength(2);
  });
  it('keeps two pilots with one name apart, and says who found no room', () => {
    const a = new PilotLog(null), b = new PilotLog(null); a.create('Freya', 'pilot'); b.create('freya', 'pilot');
    a.restore(carry(b)); expect(a.pilots.map(p => p.name)).toEqual(['Freya', 'freya 2']);
    for (let i = a.pilots.length; i < MAX_PILOTS; i++) a.create(`P${i}`, 'pilot');
    const c = new PilotLog(null); c.create('Late', 'pilot');
    expect(a.restore(carry(c)).left).toEqual(['Late']); expect(a.pilots).toHaveLength(MAX_PILOTS);
  });
  it('keeps the pilots of another computer in a shared file', () => {
    const a = new PilotLog(null), b = new PilotLog(null); a.create('Freya', 'pilot'); b.create('Ivar', 'pilot');
    expect(together(a.pilots, b.pilots).map(p => p.name)).toEqual(['Freya', 'Ivar']);
  });
  it('refuses other files in plain words, and leaves out what is damaged', () => {
    for (const raw of ['', 'hello', 'null', '[]', '{"pilots":[]}']) expect(readBackup(raw)).toMatch(/not a backup/);
    const log = new PilotLog(null); log.create('Freya', 'pilot'); log.add(flight(3)); const b = log.backup([]);
    expect(readBackup(JSON.stringify({ ...b, version: 99 }))).toMatch(/newer version/);
    const half = readBackup(JSON.stringify({ ...b, pilots: [null, { ...b.pilots[0], results: [{ kind: 'nonsense' }, flight(3)] }] }));
    expect(typeof half !== 'string' && half.pilots.map(p => p.results.length)).toEqual([1]);
  });
});
