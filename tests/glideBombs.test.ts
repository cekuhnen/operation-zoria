import { beforeAll, describe, expect, it } from 'vitest';
import { apart } from '../src/cockpit/pages';
import { STEP, createFlight } from '../src/sim/flight';
import { GlideHunt } from '../src/sim/glideHunt';
import { LEVELS, type Level } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { len, v3 } from '../src/sim/math';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[];
beforeAll(() => useRegion('border'));
const away = () => { const s = createFlight('air'); s.pos = v3(0, 3000, 5000); s.vel = v3(0, 0, 200); s.flown = true; return s; };
const wait = (m: GlideHunt, seconds: number) => { const s = away(); for (let i = 0; i < seconds * 60; i++) { s.pos = v3(0, 3000, 5000); m.step(s, STEP); } };

describe('their glide bombs', () => {
  /** One bomber drops, and nobody else comes. */
  const dropped = (seed = 1) => { const m = new GlideHunt(seed, loadout(4, false, 'rdr'), 'cadet', { jets: 0 }); wait(m, 0.1); m['quits'](m.bombers[1], 'gone'); for (const f of m.fighters) f.gone = 'left'; const b = m.bombers[0]; b.pos = v3(m.goal.x + 30000, m.goal.y + 9000, m.goal.z - 34000); b.vel = v3(-165, 0, 188); m['release'](b); return m; };
  const hit = (m: GlideHunt, i: number, by: 'gun' | 'missile', more = {}) => m['wound']({ target: m.first + i, by, pos: { ...m.bombs[i]!.pos }, off: v3(), ...more } as Parameters<GlideHunt['wound']>[0]);
  it('glide for about three minutes, and only then the position is hit, once for both', () => {
    for (const seed of [1, 2, 3, 4]) {
      const m = dropped(seed); expect(m.inbound.length).toBe(2); expect(m.toHit).toBeGreaterThan(150); expect(m.toHit).toBeLessThan(220);
      wait(m, 120); expect(m.drops).toBe(0); expect(m.phase).toBe('defend');
      for (const f of m.inbound) expect(f.pos.y).toBeGreaterThan(2000);
      wait(m, 110); expect(m.inbound.length).toBe(0); expect(m.drops).toBe(1); expect(m.phase).toBe('home');
      for (const f of m.bombs.slice(0, 2)) expect(Math.hypot(f!.pos.x - m.goal.x, f!.pos.z - m.goal.z)).toBeLessThan(80);
    }
  }, 60000);
  it('can be shot down, with one missile or two rounds each, and then harm nobody', () => {
    const m = dropped(); hit(m, 0, 'missile'); expect(m.inbound.length).toBe(1); expect(m.phase).toBe('defend');
    hit(m, 1, 'gun'); expect(m.inbound.length).toBe(1); hit(m, 1, 'gun', { wing: true }); expect(m.inbound.length).toBe(0);
    expect(m.stopped).toMatchObject({ missile: 1, wing: 1 }); expect(m.falling.length).toBe(2);
    wait(m, 90); expect(m.phase).toBe('home'); expect(m.drops).toBe(0); expect(m.falling.length).toBe(0);
  });
  it('show on your radar only from near by, can be chosen there, and Two may attack them', () => {
    const m = dropped(), s = away(), look = (d: number) => { const f = m.bombs[0]!, v = f.vel, l = Math.hypot(v.x, v.z), h = Math.atan2(-v.x, v.z); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }; for (let i = 0; i < 300; i++) { s.pos = v3(f.pos.x + v.x / l * d, f.pos.y, f.pos.z + v.z / l * d); m.step(s, STEP); } };
    look(24000); expect(m.found(m.first)).toBe(false); expect(m.offers(m.first)).toBe(false); expect(m.circles.some(c => c.report.what === 'BOMB')).toBe(true); expect(m.fix(s)?.source).toBe('SEARCH');
    look(12000); expect(m.found(m.first)).toBe(true); expect(m.circles).toEqual([]); expect(m.pick(m.first)).toBe(true);
    expect(m.fix(s)?.name).toBe('BOMB'); expect(m.hunt.one(m.first)).toBeTruthy(); expect(m.hunt.gun!(m.first)).toBe(true);
  });
  it('are fallen on by a real missile, fired with the radar lock', () => {
    const m = dropped(2), s = away(), f = m.bombs[0]!, v = { ...f.vel }, l = Math.hypot(v.x, v.z), h = Math.atan2(-v.x, v.z);
    s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) };
    let fired = false;
    for (let i = 0; i < 60 * 60 && !m.stopped.missile; i++) { if (!fired) s.pos = v3(f.pos.x + v.x / l * 9000, f.pos.y, f.pos.z + v.z / l * 9000); s.vel = v3(-v.x, 0, -v.z); m.step(s, STEP); if (i === 200) m.pick(m.first); if (!fired && i > 200 && m.weapons.locked) { m.weapons.kind = 'rdr'; fired = !m.launch(s); } }
    expect(fired).toBe(true); expect(m.stopped.missile).toBe(1);
  });
});

describe('what the F-16s recognise', () => {
  it('tell bombers from fighters by radar before they or you have to fire, and only then go for the fighters', () => {
    for (const level of levels) for (const seed of [1, 2, 3]) {
      const m = new GlideHunt(seed, undefined, level), named = (i: number) => m['known'][i].named, call = () => m.calls.filter(c => /tell them apart/.test(c.text));
      let told = -1;
      for (let t = 0; t < 420 && told < 0; t++) { wait(m, 1); if (m.cover.weapons < 4) expect(m.fighters.some(f => named(f.id))).toBe(true); if (call().length) told = m.toLine; }
      expect(told, `${level} ${seed}`).toBeGreaterThan(60); expect(call()).toHaveLength(1); expect(call()[0]).toMatchObject({ from: 'KALYNA', text: expect.stringMatching(/Su-34.*Su-35/) });
      expect(m.title(m.prize)).toBe('SU-34'); expect(m.title(0)).toBe('SU-35');
    }
  }, 60000);
  it('leave it to your own radar when there are none', () => {
    const m = new GlideHunt(1, undefined, 'pilot', { jets: 0 }); wait(m, 300);
    expect(m.title(m.prize)).toBe('HOSTILE'); expect(m.calls.some(c => c.from === 'KALYNA')).toBe(false);
  });
  it('write names beside marks only for what is known', () => {
    const m = new GlideHunt(1), s = away(), b = m.bombers[0], l = len(b.vel); wait(m, 0.1);
    const h = Math.atan2(-b.vel.x, b.vel.z); s.att = { x: 0, y: -Math.sin(h / 2), z: 0, w: Math.cos(h / 2) };
    const look = () => { for (let i = 0; i < 200; i++) { s.pos = v3(b.pos.x + b.vel.x / l * 40000, b.pos.y, b.pos.z + b.vel.z / l * 40000); m.step(s, STEP); } return m.others(s).filter(o => o.side === 'hostile'); };
    m.cover.jets.forEach(j => { j.away = true; });
    const before = look(); expect(before.length).toBeGreaterThan(1); expect(before.every(o => !o.tag && o.name === 'HOSTILE')).toBe(true);
    for (const k of m['known']) k.named = true;
    const after = look(); expect(after.every(o => o.tag)).toBe(true); expect(new Set(after.map(o => o.name))).toEqual(new Set(['SU-34', 'SU-35']));
  });
  it('keeps names on the radar page apart', () => {
    const out = apart([[100, 100, 'SU-34'], [105, 104, 'SU-34'], [102, 106, 'SU-35'], [300, 100, 'SU-34']]);
    expect(out.length).toBe(3); expect(out.filter(q => q[2] === 'SU-34').map(q => q[3]).sort()).toEqual([1, 2]);
    for (const a of out) for (const b of out) if (a !== b) expect(Math.abs(a[0] - b[0]) >= 70 || Math.abs(a[1] - b[1]) >= 15).toBe(true);
  });
});
