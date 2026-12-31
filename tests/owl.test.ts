import { beforeAll, describe, expect, it } from 'vitest';
import { CargoJet, GlobalEye } from '../src/render/globaleye';
import { type Flight, axes, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { standardLoad } from '../src/sim/loadout';
import { type Vec3, fromHeadingPitch, len, norm, v3 } from '../src/sim/math';
import { OWL, Owl } from '../src/sim/owl';
import { ROOM, planOf } from '../src/sim/plan';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { sourceWord } from '../src/cockpit/contacts';
import { useRegion } from './heights';

const lookAlong = (d: Vec3) => fromHeadingPitch(Math.atan2(d.x, -d.z), Math.asin(d.y / len(d)));
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), DT = 1 / 60;
const make = (level: Level = 'pilot', seed = 4) => new Owl(seed, standardLoad('owl'), level);
/** Put the jet beside something, flying the same way. */
const beside = (s: Flight, m: { pos: Vec3; vel: Vec3 }, side = 900, back = 700) => {
  const v = norm(m.vel);
  s.onGround = false; s.flown = true;
  s.pos = v3(m.pos.x - v.z * side - v.x * back, m.pos.y - 200, m.pos.z + v.x * side - v.z * back);
  s.vel = { ...m.vel }; s.att = lookAlong(v);
};
/** Fly beside the radar plane until something happens, with the own radar silent. */
const guard = (m: Owl, s: Flight, until: () => boolean, most = 900) => {
  m.radar.search = 'silent';
  for (let t = 0; t < most && !until() && m.phase === 'defend'; t += DT) { beside(s, m.owl); m.step(s, DT); s.crashed = null; }
};

beforeAll(() => useRegion('gotland'));

describe('the radar plane', () => {
  it('circles on its post and waits for you', () => {
    const m = make(), s = createFlight('runway');
    for (let i = 0; i < 60 * 300; i++) m.step(s, DT);
    expect(Math.hypot(m.owl.pos.x - m.point.x, m.owl.pos.z - m.point.z)).toBeLessThan(OWL.circle * 1.4);
    expect(m.owl.pos.y).toBeGreaterThan(OWL.height - 400);
    expect([m.metAt, m.begunAt, m.coming.length]).toEqual([0, 0, 0]);
    expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'UGGLA' });
  });
  it('shows you everything while your own radar is silent, and says whose picture that is', () => {
    const m = make(), s = createFlight('air');
    guard(m, s, () => m.coming.length > 0 && m.time > m.begunAt + 60);
    expect(m.radar.emits).toBe(false);
    m.next(s);
    const f = m.locate(s, m.selected)!, b = m.fighters[m.selected];
    expect(f.link).toBe('UGGLA');
    expect(len(sub(f.pos, b.pos))).toBeLessThan(1);
    expect(sourceWord(f, s)).toBe('UGGLA');
    // It guides a radar missile too, until it goes dark.
    expect(m.weapons.held(m.selected)).toBe(true);
    m.dark = true;
    expect(m.weapons.held(m.selected)).toBe(false);
    expect(m.locate(s, m.selected)!.link).toBeUndefined();
  });
  it('is as large as the real one, and the cargo jet hides two fighters', () => {
    const g = new GlobalEye().size(), c = new CargoJet().size();
    expect(g.z).toBeGreaterThan(29.5); expect(g.z).toBeLessThan(31); expect(g.x).toBeGreaterThan(28); expect(g.x).toBeLessThan(29.5);
    expect(g.y).toBeGreaterThan(7.5); expect(g.y).toBeLessThan(8.2);
    expect(c.z).toBeGreaterThan(54); expect(c.z).toBeLessThan(56); expect(c.x).toBeGreaterThan(47); expect(c.x).toBeLessThan(48.5);
  });
});

describe('the reaction', () => {
  it('begins with a cargo flight, then a bait that only comes near and turns away', () => {
    const m = make(), s = createFlight('air');
    guard(m, s, () => m.coming.length > 0);
    expect(m.begunAt).toBeGreaterThan(m.metAt);
    expect(m.coming.every(b => b.id < m.ahead)).toBe(true);
    let nearest = Infinity;
    guard(m, s, () => { for (const b of m.baits) nearest = Math.min(nearest, len(sub(b.pos, m.owl.pos))); return m.sprungAt > 0; });
    expect(nearest).toBeGreaterThan(30000);
    expect(m.calls.some(c => /pull you far out/.test(c.text))).toBe(true);
  });
  it('hides fighters below the cargo flight that no display shows, but that are really there', () => {
    const m = make(), s = createFlight('air');
    guard(m, s, () => m.time > m.begunAt + 80 && m.begunAt > 0);
    for (const b of m.lurkers) {
      expect(m.shows(b)).toBe(false);
      expect(m.present(b)).toBe(true);
      expect(len(sub(b.pos, m.ally.pos))).toBeLessThan(40);
      expect(b.pos.y).toBeLessThan(m.ally.pos.y - 8);
    }
    expect(m.sighted(s, -1).map(o => o.name)).not.toContain('SU-35');
    const names = JSON.stringify([m.objective(s), m.calls, m.others(s)]);
    expect(names).not.toMatch(/below|belly|hid/i);
  });
  it('springs the trap close to the radar plane, which goes dark and dives', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = make('pilot', seed), s = createFlight('air');
      guard(m, s, () => m.sprungAt > 0);
      expect(m.found).toBe('');
      const d = len(sub(m.ally.pos, m.owl.pos));
      expect(d, `seed ${seed}`).toBeLessThan(26000);
      expect(m.coming.length).toBe(m.fighters.length);
      const high = m.owl.pos.y;
      for (let i = 0; i < 60 * 20; i++) { beside(s, m.owl); m.step(s, DT); s.crashed = null; }
      expect([m.dark, m.linked, m.blinded]).toEqual([true, false, 1]);
      expect(m.owl.pos.y).toBeLessThan(high - 600);
    }
  });
  it('begins without you too, if you never come', () => {
    const m = make(), s = createFlight('runway');
    for (let t = 0; t < OWL.patience + 2; t += DT) m.step(s, DT);
    expect(m.begunAt).toBeGreaterThan(OWL.patience - 1);
    expect(m.metAt).toBe(0);
  });
});

describe('looking at the cargo flight', () => {
  const found = (m: Owl, s: Flight, side: number, back: number, turn = false) => {
    guard(m, s, () => m.time > m.begunAt + 40 && m.begunAt > 0);
    for (let i = 0; i < 60 * 12 && !m.sprungAt; i++) { beside(s, m.ally, side, back); if (turn) s.att = lookAlong(norm(sub(m.ally.pos, s.pos))); m.step(s, DT); s.crashed = null; }
  };
  it('finds them by eye from close by, and by camera from further away', () => {
    const a = make(), s = createFlight('air');
    found(a, s, 1500, 500);
    expect(a.found).toBe('eyes');
    const b = make(), t = createFlight('air');
    found(b, t, 3500, 4000, true);
    expect(b.found).toBe('camera');
    const c = make(), u = createFlight('air');
    found(c, u, 9000, 9000, true);
    expect(c.found).toBe('');
  });
  it('makes the bait give up, so that fewer are left to fight', () => {
    const m = make(), s = createFlight('air');
    found(m, s, 1500, 500);
    for (let i = 0; i < 60 * 20; i++) { beside(s, m.owl); m.step(s, DT); s.crashed = null; }
    expect(m.quit).toBe(2);
    expect(m.baits.every(b => b.gone === 'left')).toBe(true);
    expect(m.coming.every(b => b.id >= m.ahead)).toBe(true);
  });
  it('stops the bait even before it has come', () => {
    const m = make(), s = createFlight('air');
    guard(m, s, () => m.begunAt > 0);
    for (let i = 0; i < 60 * 30; i++) { beside(s, m.sprungAt ? m.owl : m.ally, 1500, 500); m.step(s, DT); s.crashed = null; }
    expect(m.found).toBe('eyes');
    expect(m.sprungAt).toBeLessThan(m.begunAt + OWL.bait.after);
    expect([m.quit, m.baits.every(b => b.gone === 'left')]).toEqual([2, true]);
    expect(JSON.stringify(m.log)).not.toMatch(/came from the south-east/);
    expect(m.calls.some(c => /Two more on the way from the south-east have turned round/.test(c.text))).toBe(true);
  });
  it('can be left to Two', () => {
    const run = new Sortie({ kind: 'owl', place: 'gotland', seed: 4, level: 'pilot', wing: true }, standardLoad('owl')), m = run.mission as Owl, s = createFlight('air');
    m.radar.search = 'silent';
    const go = (until: () => boolean) => { for (let t = 0; t < 600 && !until(); t += DT) { beside(s, m.owl); run.step(s, DT); s.crashed = null; } };
    go(() => m.begunAt > 0 && m.time > m.begunAt + 5);
    // On your wing, as after the flight out together.
    Object.assign(run.wing!, { pos: v3(s.pos.x + 100, s.pos.y, s.pos.z), vel: { ...s.vel } });
    const menu = run.orders(s);
    expect(menu.choices.find(c => c.order === 'search')).toMatchObject({ text: 'Look at the cargo flight', can: true });
    // The menu does not give the surprise away.
    expect(menu.usual).not.toBe('search');
    run.give('search');
    go(() => m.sprungAt > 0);
    expect(m.found).toBe('two');
    expect(m.sweep()).toBeNull();
  });
});

describe('the radio', () => {
  /** What is really heard, with nothing cut off before it goes out. */
  const heard = (by: 'nobody' | 'eyes') => {
    const run = new Sortie({ kind: 'owl', place: 'gotland', seed: 4, level: 'pilot' }, standardLoad('owl')), m = run.mission as Owl, s = createFlight('air'), all: string[] = [];
    m.radar.search = 'silent';
    for (let t = 0; t < 600 && !(m.sprungAt && m.time > m.sprungAt + 30); t += DT) {
      beside(s, by === 'eyes' && m.begunAt && m.time > m.begunAt + 40 && !m.sprungAt ? m.ally : m.owl, 1500, 500); run.step(s, DT); s.crashed = null;
      for (const c of run.radio.calls) if (all.at(-1) !== c.text && !all.slice(-3).includes(c.text)) all.push(c.text);
    }
    return all.join('\n');
  };
  it('tells the whole surprise, one call after the other', () => {
    expect(heard('nobody')).toMatch(/Fighters, right beside us! Two, out from under Cargo 71![^]*Radar off, we dive[^]*What was that below us\?/);
  });
  it('praises you before anything else is said', () => {
    expect(heard('eyes')).toMatch(/Look below the cargo flight! Two Su-35s[^]*So that was the plan. Well seen![^]*What was that below us\?[^]*their plan is worth nothing/);
  });
});

describe('the end', () => {
  const sprung = () => { const m = make(), s = createFlight('air'); guard(m, s, () => m.sprungAt > 0); return { m, s }; };
  it('brings the radar plane back to its post once all of them are gone', () => {
    const { m, s } = sprung();
    for (const b of m.fighters) b.gone = 'shot';
    m.step(s, DT);
    expect([m.phase, m.kept, m.linked]).toEqual(['home', true, true]);
    expect(m.objective(s)).toMatch(/back on its post/);
  });
  it('fails when the radar plane is shot down, and nobody dies', () => {
    const { m, s } = sprung();
    m.owl.state = 'lost';
    m.step(s, DT);
    expect([m.phase, m.failure]).toEqual(['failed', 'The radar plane was shot down']);
    expect(m.job.words.down).toMatch(/good parachutes/);
  });
  it('fails when you shoot down the cargo flight, whose pilots get out', () => {
    const { m, s } = sprung(), n = m.known.length - 1;
    for (let i = 0; i < 8 && m.phase === 'defend'; i++) m['wound']({ target: n, by: 'missile', pos: { ...m.ally.pos }, off: v3(), way: { ...m.ally.vel } } as never);
    expect(m.phase).toBe('failed');
    expect(m.failure).toMatch(/civil cargo flight. Its two pilots got out/);
    m.step(s, DT);
  });
  it('never lets you aim at the cargo flight', () => {
    const { m, s } = sprung();
    for (let i = 0; i < 12; i++) { m.next(s); expect(m.selected).not.toBe(m.known.length - 1); }
  });
});

describe('what the player reads', () => {
  it('has a briefing that hints at the task and keeps the secret', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) {
      const b = briefing({ kind: 'owl', place: 'gotland', level });
      expect(b.title).toBe('The owl');
      expect(b.situation).toMatch(/GlobalEye/);
      expect(b.expect).toMatch(/look/);
      expect(JSON.stringify(b)).not.toMatch(/Cargo|belly|hidden below/);
    }
    expect(timeLeft({ kind: 'owl', place: 'gotland', seed: 1, level: 'pilot' }, standardLoad('owl'))).toMatch(/No hurry/);
  });
  it('has a plan for every stage that fits the display', () => {
    const run = new Sortie({ kind: 'owl', place: 'gotland', seed: 4, level: 'pilot', wing: true }, standardLoad('owl')), m = run.mission as Owl, s = createFlight('air'), seen: string[] = [];
    const look = () => {
      const p = planOf(run, s);
      seen.push(p.steps[p.at].key);
      for (const q of p.steps) expect(q.text.length, q.text).toBeLessThanOrEqual(ROOM.step);
      for (const q of p.parties) { expect(q.does.length, q.does).toBeLessThanOrEqual(ROOM.does); expect(q.name.length).toBeLessThanOrEqual(ROOM.name); }
    };
    s.pos = v3(0, 3000, 0); s.vel = v3(0, 0, -200); s.onGround = false; s.flown = true;
    run.step(s, DT); look();
    guard(m, s, () => m.coming.length > 0); look();
    guard(m, s, () => m.sprungAt > 0); look();
    for (const b of m.fighters) b.gone = 'shot';
    m.step(s, DT); look();
    expect(seen).toEqual(['join', 'guard', 'save', 'home']);
  });
  it('tells the whole story in the debrief', () => {
    const run = new Sortie({ kind: 'owl', place: 'gotland', seed: 4, level: 'pilot' }, standardLoad('owl')), m = run.mission as Owl, s = createFlight('air');
    guard(m, s, () => m.sprungAt > 0);
    for (const b of m.fighters) b.gone = 'shot';
    m.step(s, DT);
    m.phase = 'done';
    const r = run.report(s), all = JSON.stringify(r);
    expect(r.success).toBe(true);
    expect(all).toMatch(/back on its post/);
    expect(all).toMatch(/Flew on to Copenhagen/);
    expect(run.result(r)).toMatchObject({ kind: 'owl', fighters: 0 });
    expect(axes(s.att).up.y).toBeGreaterThan(0.5);
  });
});
