import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { v3 } from '../src/sim/math';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { TOSS } from '../src/sim/toss';
import { load } from './arms';
import { scouted } from './scouted';
import { useRegion } from './heights';
import { type Hand, toss } from './tossPilot';

const go = (o: Hand = {}) => { useRegion('carpathians'); return toss(o); };

describe('throwing a bomb', () => {
  const pilots: [string, Hand][] = [['by the book', {}], ['with the stick right back, as with a key', { pull: 1 }], ['with a gentle pull', { pull: 0.4 }], ['at once', { react: 0 }], ['late', { react: 1.5 }],
    ['slowly', { speed: 200 }], ['fast', { speed: 290 }], ['from the side', { beside: -1500 }], ['on Veteran', { level: 'veteran', beside: 500 }]];
  for (const [name, o] of pilots) it(`hits ${name}`, () => {
    const r = go(o);
    expect(r.said).toMatch(/^Toss/); expect(r.cues[0]).toMatch(/^PULL IN/); expect(r.cues).toContain('PULL UP');
    expect(r.dropped).toBe(1); expect(r.t.gone).toBe(true); expect(r.s.crashed).toBeNull();
    expect(r.left!.range).toBeGreaterThan(2000);
    expect(r.left!.climb).toBeLessThan(40);
  });
  it('from high up needs no pull', () => {
    const r = go({ height: 1500 });
    expect(r.said).toMatch(/drops by itself/); expect(r.cues).toEqual(['HOLD']); expect(r.t.gone).toBe(true);
  });
  it('hits with the key let go after three seconds, and tells when that is', () => {
    for (const height of [90, 1500]) { const r = go({ height, keep: TOSS.keep + 0.1 }); expect(r.news).toContain('The bomb is set: you can let go. Press again to cancel'); expect(r.dropped).toBe(1); expect(r.t.gone).toBe(true); }
  });
  it('drops nothing when the key is let go sooner, and says how long to hold it', () => {
    const r = go({ keep: TOSS.keep - 0.2 }); expect(r.dropped).toBe(0); expect(r.m.weapons.count('mk')).toBeGreaterThan(0); expect(r.news.join()).toMatch(/Hold for 3 seconds/);
  });
  it('drops nothing when you fly past, and says why', () => {
    useRegion('carpathians');
    const r = go({ beside: 700, blind: true });
    expect(r.dropped).toBe(0); expect(r.cues).toContain('STEER'); expect(r.m.weapons.toss).toBeNull();
  });

  const near = (dist: number) => {
    useRegion('carpathians');
    const m = new Strike(3, load('strike', 'Plain bombs'), 'cadet'), t = m.sites.find(x => x.what === 'launcher')!, s = createFlight('air');
    m.sites.forEach(x => { if (x !== t) x.gone = true; }); scouted(m).selected = t.id;
    s.pos = v3(t.pos.x, groundHeight(t.pos.x, t.pos.z) + 300, t.pos.z + dist); s.vel = v3(0, 0, -220);
    m.step(s, STEP);
    return { m, s, t };
  };
  it('leaves an ordinary drop as it was: over the target, beyond it, and away from it', () => {
    const a = near(1500); expect(a.m.launch(a.s)).toBe(''); expect(a.m.weapons.flying).toHaveLength(1);
    const b = near(300); expect(b.m.launch(b.s)).toBe('');
    const c = near(6000); c.s.vel = v3(0, 0, 220); expect(c.m.launch(c.s)).toBe('');
  });
  /** A bomb that is set, with nobody holding the key any more. */
  const ready = () => {
    const q = near(8000), w = q.m.weapons;
    expect(q.m.launch(q.s)).toMatch(/^Toss/); w.salvo = true;
    for (let i = 0; i < 60 * TOSS.keep + 2; i++) q.m.step(q.s, STEP);
    w.salvo = false; q.m.step(q.s, STEP); expect(w.set).toBe(true);
    return { ...q, w };
  };
  it('keeps a bomb that is set on board after a second press, without the target, and with nobody at the controls', () => {
    const a = ready(), n = a.w.missiles; expect(a.m.launch(a.s)).toMatch(/cancelled/); a.w.salvo = true; a.m.step(a.s, STEP); expect(a.w.toss).toBeNull(); expect(a.w.missiles).toBe(n);
    const b = ready(); expect(b.m.deselect()).toBe(true); expect(b.w.toss).toBeNull();
    const c = ready(); c.w.cease(); expect(c.w.toss).toBeNull();
    const d = ready(); d.w.putAway(); d.m.step(d.s, STEP); expect(d.w.toss).toBeNull();
  });
  it('does not send a bomb that is set to another target', () => {
    const { m, s, t, w } = ready(), other = m.sites.find(x => x !== t)!;
    other.gone = false; other.pos = v3(t.pos.x + 300, t.pos.y, t.pos.z); scouted(m);
    expect(m.pick(other.id)).toBe(true); m.news = ''; m.step(s, STEP); m.step(s, STEP); expect(m.news).toMatch(/target has changed/);
    expect(w.toss).toBeNull(); expect(m.selected).toBe(other.id);
  });
  it('is only for plain bombs', () => {
    const { m, s } = near(6000);
    m.weapons.cycle(); while (m.weapons.kind === 'mk') m.weapons.cycle();
    m.launch(s); expect(m.weapons.toss).toBeNull();
  });
});
