import { beforeAll, describe, expect, it } from 'vitest';
import { gather, hueOf } from '../src/cockpit/contacts';
import { Mig31 } from '../src/render/mig31';
import { DEFECTION, Defection } from '../src/sim/defection';
import { STEP, axes, createFlight } from '../src/sim/flight';
import { fromHeadingPitch, len, norm, v3 } from '../src/sim/math';
import type { Level } from '../src/sim/levels';
import { standardLoad } from '../src/sim/loadout';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { FIELD, groundHeight, onRunway } from '../src/sim/terrain';
import { defect } from './defectorPilot';
import { useRegion } from './heights';

beforeAll(() => useRegion('lapland'));
const task = (level: Level = 'pilot') => ({ kind: 'defector', place: 'lapland', seed: 4, level }) as const;
const make = (level: Level = 'pilot') => new Defection(4, standardLoad('defector'), level);
/** Fly `range` metres behind contact `i` for some seconds, looking at it. */
const behind = (m: Defection, i: number, range: number, seconds: number) => {
  const s = createFlight('air'), t = () => i === m.fighters.length ? m.bombers[0] : m.fighters[i];
  m.pick(i);
  for (let k = 0; k < seconds * 60; k++) {
    const b = t(), d = norm(b.vel);
    Object.assign(s, { pos: v3(b.pos.x - d.x * range, b.pos.y + 20, b.pos.z - d.z * range), vel: { ...b.vel }, att: fromHeadingPitch(Math.atan2(d.x, -d.z), 0) });
    m.damage.repair(); m.step(s, STEP); s.crashed = null;
  }
  return s;
};

describe('who is who', () => {
  it('is not known at the start, and nobody else is there yet', () => {
    const m = make(), s = createFlight('air');
    m.step(s, STEP);
    const list = gather(m.radar, m.others(s), m.fix(s), m.selected);
    expect(list.map(c => `${c.name} ${hueOf(c)}`)).toEqual(['UNKNOWN #ffb84d']);
    // The report from the ground is a few seconds old at most.
    expect(len(v3(m.fix(s)!.pos.x - m.bombers[0].pos.x, 0, m.fix(s)!.pos.z - m.bombers[0].pos.z))).toBeLessThan(1500);
    expect(m.objective(s)).toMatch(/^Find the defector: follow STEER, \d+ km/);
    expect([m.coming.length, m.waiting]).toEqual([0, 2]);
  });
  it('cannot be told by radar, only its type', () => {
    const m = make(), at = m.fighters.length;
    behind(m, at, 10000, 8);
    expect([m.sideOf(at), m.known[at].typed]).toEqual(['unknown', true]);
    expect(m.fix(createFlight('air'))?.name).toBe('MIG-31');
  });
  it('is told by the camera', () => {
    const m = make(), at = m.fighters.length;
    behind(m, at, 6000, 3);
    expect(m.recognised).toBe(true);
    expect(m.metAt).toBeGreaterThan(0);
    expect(m.calls.some(c => c.from === 'GUEST' && /it is me/.test(c.text))).toBe(true);
  });
  it('shows in his wings: he rocks them only while you are near and do not know him', () => {
    const m = make(), at = m.fighters.length, lean = (range: number) => { let most = 0; for (let k = 0; k < 8; k++) { behind(m, at, range, 0.4); most = Math.max(most, Math.abs(axes(m.bombers[0].body.att).right.y)); } return most; };
    expect(lean(20000)).toBeLessThan(0.1); expect(lean(9000)).toBeGreaterThan(0.35);
    behind(m, at, 6000, 3); expect(lean(6000)).toBeLessThan(0.1);
  });
  it('matters: launching at a stranger needs a second press, and at him is refused once he is known', () => {
    const m = make(), at = m.fighters.length, s = behind(m, at, 6000, 0.2);
    Object.assign(m.weapons, { lock: 1 });
    if (m.weapons.locked) expect(m.launch(s)).toMatch(/Nobody knows yet/);
    behind(m, at, 6000, 3);
    expect(m.offers(at)).toBe(false);
  });
});

describe('the defector', () => {
  it('flies home, lands from the north, leaves the runway and stops, without touching anything on the way', () => {
    for (const seed of [1, 2, 3]) {
      const m = new Defection(seed), s = createFlight('runway'), b = m.bombers[0];
      for (const f of m.fighters) f.gone = 'left';
      let low = Infinity, jump = 0, fastDown = 0, touch: { x: number; z: number } | null = null, was = { ...b.pos };
      for (let i = 0; i < 3600 * 16 && !m.parked; i++) {
        const sink = -b.vel.y;
        m.step(s, STEP);
        jump = Math.max(jump, len(v3(b.pos.x - was.x, b.pos.y - was.y, b.pos.z - was.z)) - len(b.vel) * STEP); was = { ...b.pos };
        if (m.stage === 'run' || m.stage === 'join') low = Math.min(low, b.pos.y - groundHeight(b.pos.x, b.pos.z));
        if (m.stage === 'roll' && !touch) { touch = { x: b.pos.x, z: b.pos.z }; fastDown = sink; }
        if (m.stage === 'roll') expect(onRunway(b.pos.x, b.pos.z)).toBe(true);
      }
      expect(m.phase).toBe('home'); expect(m.parked).toBe(true);
      expect(low).toBeGreaterThan(150); expect(jump).toBeLessThan(0.3); expect(fastDown).toBeLessThan(3.2);
      expect(Math.abs(touch!.x)).toBeLessThan(6); expect(touch!.z).toBeLessThan(-300);
      expect(b.pos.x).toBeGreaterThan(FIELD.halfWidth + 20); expect(b.pos.y).toBeCloseTo(FIELD.elevation + DEFECTION.stand, 1);
    }
  });
  it('is hit by your own rounds like by theirs, and that is noticed', () => {
    const m = make(), at = m.fighters.length, hit = () => (m as unknown as { wound(h: object): void }).wound({ target: at, by: 'missile', off: v3(), way: v3(0, 0, 1) });
    hit();
    expect([m.own, m.recognised]).toEqual([1, true]);
    for (let i = 0; i < 12; i++) hit();
    m.step(createFlight('runway'), STEP);
    expect([m.phase, m.failure]).toEqual(['failed', 'You shot down the defector. He ejected in time']);
  });
  it('is drawn at the true size of a MiG-31', () => {
    const { x, z } = new Mig31().size();
    expect(z).toBeGreaterThan(22); expect(z).toBeLessThan(23); expect(x).toBeGreaterThan(13); expect(x).toBeLessThan(14);
  });
});

describe('the MiG-29s', () => {
  /** Beside him, unhurt, for some seconds. */
  const beside = (m: Defection, seconds: number, each: () => boolean | void = () => {}) => {
    const s = createFlight('air'), b = m.bombers[0];
    for (let i = 0; i < seconds * 60 && m.phase === 'defend'; i++) {
      Object.assign(s, { pos: v3(b.pos.x, b.pos.y + 40, b.pos.z - 900), vel: { ...b.vel }, att: fromHeadingPitch(Math.atan2(b.vel.x, -b.vel.z), 0) });
      m.damage.repair(); m.step(s, STEP); s.crashed = null;
      if (each()) break;
    }
    return s;
  };
  it('leave you some time beside him, then come from the side and are known as hostile', () => {
    for (const seed of [1, 2, 3]) {
      const m = new Defection(seed, standardLoad('defector'));
      beside(m, 200, () => m.coming.length > 0);
      expect(m.time - m.metAt).toBeGreaterThan(DEFECTION.calm - 1); expect(m.time - m.metAt).toBeLessThan(DEFECTION.calm + 2);
      expect(m.coming).toHaveLength(DEFECTION.early.pilot);
      for (const b of m.coming) { expect(len(v3(b.pos.x - m.bombers[0].pos.x, 0, b.pos.z - m.bombers[0].pos.z))).toBeGreaterThan(20000); expect(m.sideOf(b.id)).toBe('hostile'); }
      expect([m.flies, m.fighters[m.selected]?.id]).toEqual(['redmig29', m.selected]);
    }
  });
  it('are no faster than your loaded jet without afterburner while they travel, and light theirs only to fight', () => {
    const m = make(); let fast = 0;
    beside(m, 330, () => { for (const b of m.coming) if (m.bombers[0].pos && len(v3(b.pos.x - m.bombers[0].pos.x, 0, b.pos.z - m.bombers[0].pos.z)) > 7000) { fast = Math.max(fast, len(b.vel)); if (b.plan === 'attack') expect(b.throttle).toBeLessThan(0.95); } });
    expect(fast * 3.6).toBeGreaterThan(800); expect(fast * 3.6).toBeLessThan(1100);
  });
  it('split up: the first one goes for you, the other for him', () => {
    const m = make(), after = new Map<number, number>();
    beside(m, 200, () => m.coming.length > 0);
    expect(m.radar.emits).toBe(true); beside(m, 40);
    const prey = (m as unknown as { prey(b: object, s: object): object }), you = createFlight('air');
    you.pos = { ...m.fighters[0].pos, x: m.fighters[0].pos.x + 9000 };
    for (const b of m.coming) after.set(b.id, +(prey.prey(b, you) === you));
    expect([after.get(0), after.get(1)]).toEqual([1, 0]);
  });
  it('carry a jammer until their electrics are hit', () => {
    const m = make(); beside(m, 200, () => m.coming.length > 0);
    const b = m.fighters[0]; expect(b.faint).toBe(DEFECTION.mig.jammer.pilot);
    const real = b.frame.state.bind(b.frame); b.frame.state = p => p === 'electrics' ? 2 : real(p);
    beside(m, 0.1); expect(b.faint).toBeUndefined();
  });
  it('carry heat seekers only', () => {
    const m = make('veteran'); let shots = 0;
    beside(m, 400, () => { for (const x of m.missiles) { shots++; expect(x.own?.by).toBeUndefined(); } });
    expect(shots).toBeGreaterThan(0);
  });
  it('send the second group only after a pause, once the first one is beaten', () => {
    const m = make();
    beside(m, 200, () => m.coming.length > 0);
    const at = m.time;
    for (const b of m.coming) b.gone = 'shot';
    beside(m, 100, () => m.coming.length > 0);
    expect(m.time - at).toBeGreaterThan(DEFECTION.pause - 1); expect(m.time - at).toBeLessThan(DEFECTION.pause + 2);
    expect([m.coming.length, m.waiting]).toEqual([DEFECTION.later.pilot, 0]);
    for (const b of m.coming) b.gone = 'shot';
    const s = beside(m, 1);
    expect(m.objective(s)).toMatch(/The sky is clear. Bring him home/);
  });
  it('come for him in the end, also if nobody has found him', () => {
    const m = make(), s = createFlight('runway');
    for (let i = 0; i < 60 * 700 && !m.coming.length; i++) m.step(s, STEP);
    const { x, z } = m.bombers[0].pos;
    expect(m.recognised).toBe(false); expect(Math.hypot(x, z)).toBeLessThan(DEFECTION.first); expect(Math.hypot(x, z)).toBeGreaterThan(DEFECTION.first - 1000);
  });
  it('stay out of sight until then, however near you fly to where they wait', () => {
    const m = make(), s = createFlight('air');
    s.pos = { ...m.fighters[0].pos }; s.pos.y += 300; m.step(s, STEP);
    expect(m.shows(m.fighters[0])).toBe(false); expect(m.others(s).length).toBeLessThan(2); expect(m.missiles).toHaveLength(0);
  });
});

describe('the whole mission', () => {
  it('can be won by a fair pilot who looks first and stays with him', () => {
    expect([1, 2, 3].filter(seed => defect(seed, 'cadet').m.phase === 'home').length).toBeGreaterThanOrEqual(2);
  }, 30000);
  it('is lost by staying at home', () => { expect(defect(1, 'pilot', { how: 'away' }).m.failure).toMatch(/shot down/); }, 60000);
  it('is briefed for every level, and says that the crisis is invented', () => {
    for (const level of ['cadet', 'pilot', 'veteran'] as const) { const b = briefing(task(level)); expect(b.task).toHaveLength(3); expect(b.situation).toMatch(/Fictional scenario/); }
    expect(briefing(task('veteran')).expect).toMatch(/MiG-29s .* possibly in several groups/);
    expect(timeLeft(task(), standardLoad('defector'))).toMatch(/needs \d:\d\d more/);
  });
  it('gives a perfect flight 100', () => {
    const run = new Sortie(task(), standardLoad('defector')), m = run.mission as Defection, s = createFlight('runway');
    Object.assign(m, { phase: 'done', stage: 'parked', metAt: 100, shot: { gun: 1, missile: 3, wing: 0 } }); m.bombers[0].state = 'safe'; s.touchdown = 1;
    const r = run.report(s);
    expect([r.score, r.success]).toEqual([100, true]);
    expect(r.facts).toContainEqual(['The defector', 'Landed at your airfield']);
    expect(run.result(r)).toMatchObject({ kind: 'defector', fighters: 4 });
  });
});
