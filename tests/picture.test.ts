import { describe, expect, it } from 'vitest';
import { gather, sourceWord } from '../src/cockpit/contacts';
import { Airfield } from '../src/sim/airfield';
import { Advance } from '../src/sim/advance';
import { BearHunt } from '../src/sim/bearHunt';
import { Duel } from '../src/sim/duel';
import { type Flight, createFlight } from '../src/sim/flight';
import { Hornets } from '../src/sim/hornets';
import { Intercept } from '../src/sim/intercept';
import { LEVELS } from '../src/sim/levels';
import { loadout } from '../src/sim/loadout';
import { type Vec3, v3 } from '../src/sim/math';
import { EYES, FADE, LOW, Picture, type Plane, type Size, eyesOn } from '../src/sim/memory';
import { Range } from '../src/sim/range';
import { Sortie } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';

const STEP = 1 / 60, who = { name: 'X', side: 'hostile' as const };
/** High over the sea, flying north. */
const high = (x = 0, z = 0): Flight => { const s = createFlight('air'); s.pos = v3(x, 9000, z); s.vel = v3(0, 0, -230); s.flown = true; return s; };
const plane = (pos: Vec3, size: Size = 'fighter'): Plane => ({ pos, vel: v3(0, 0, -200), size });
/** Nothing on radar. */
const none = [null, null];

describe('your eyes', () => {
  it('see large aircraft from further away than small ones, and nothing straight behind', () => {
    const s = high(), sizes = ['drone', 'helicopter', 'fighter', 'striker', 'bomber'] as const;
    for (const size of sizes) {
      const r = EYES[size];
      expect(eyesOn(s, v3(0, 9000, -r + 50), size)).toBe(true); expect(eyesOn(s, v3(r - 50, 9000, 0), size)).toBe(true);
      expect(eyesOn(s, v3(0, 9000, -r - 50), size)).toBe(false); expect(eyesOn(s, v3(0, 9000, r / 2), size)).toBe(false);
    }
    expect(sizes.map(q => EYES[q])).toEqual([...sizes.map(q => EYES[q])].sort((a, b) => a - b));
  });
});

describe('the picture of the sky', () => {
  it('goes from seen to remembered to reported', () => {
    const s = high(), p = new Picture(LEVELS.pilot), b = plane(v3(0, 9000, -3000)), list = [[0, b]] as const;
    p.watch(s, list, none, 1, 1);
    expect(p.fix(s, 0, b, null, who, 1)).toMatchObject({ source: 'VISUAL', pos: b.pos }); expect(p.trace(0, 'fighter', who, 1, false)).toBeNull();
    b.pos = v3(0, 9000, 3000); p.watch(s, list, none, 2, 1);
    expect(p.fix(s, 0, b, null, who, 5)).toMatchObject({ source: 'SEARCH', pos: { z: -3000 }, mark: { age: 4, live: false } });
    expect(p.trace(0, 'fighter', who, 5, false)).toMatchObject({ side: 'hostile', pos: { z: -3000 }, live: false });
    p.tell(list, 6);
    b.pos = v3(0, 9000, 3500);
    expect(p.fix(s, 0, b, null, who, 8)).toMatchObject({ source: 'GROUND', pos: { z: 3000 } });
  });
  it('forgets a fighter soon and a bomber later, but never the one you chose', () => {
    const s = high(), p = new Picture(LEVELS.pilot), b = plane(v3(0, 9000, -1000)), fade = LEVELS.pilot.fade;
    p.watch(s, [[0, b]], none, 0, 1); b.pos = v3(0, 9000, 3000); p.watch(s, [[0, b]], none, 0.3, 1);
    expect(p.trace(0, 'fighter', who, fade - 1, false)!.fade).toBeLessThan(0.1);
    expect(p.trace(0, 'fighter', who, fade + 1, false)).toBeNull(); expect(p.trace(0, 'fighter', who, fade + 1, true)).toMatchObject({ fade: 0, chosen: true });
    expect(p.trace(0, 'bomber', who, fade + 1, false)).not.toBeNull(); expect(p.trace(0, 'bomber', who, FADE + 1, false)).toBeNull();
    expect(p.fix(s, 0, b, null, who, 500)).toMatchObject({ source: 'SEARCH', mark: { age: 500 } });
    p.watch(s, [[0, null]], none, 501, 1); expect(p.place(0)).toBeNull();
  });
  it('hears of low fighters more rarely, unless a friend sees them', () => {
    const p = new Picture(LEVELS.pilot), y = groundHeight(-90000, 0), b = plane(v3(-90000, y + LOW.height - 50, 0)), list = [[0, b]] as const, heard = (seen?: () => boolean) => {
      let n = 0; for (let i = 0; i < LOW.every * 2; i++) { b.pos = { ...b.pos, x: b.pos.x + 1 }; p.tell(list, i, false, seen); if (p.place(0)?.x === b.pos.x) n++; } return n; };
    expect(heard()).toBe(2); expect(heard(() => true)).toBe(LOW.every * 2); b.pos.y += 5000; expect(heard()).toBe(LOW.every * 2);
  });
  it('gives Cadet more help than Veteran', () => {
    const { cadet: c, pilot: p, veteran: v } = LEVELS;
    expect(c.report).toBeLessThan(p.report); expect(p.report).toBeLessThan(v.report); expect(c.fade).toBeGreaterThan(p.fade); expect(p.fade).toBeGreaterThan(v.fade); expect(c.warn).toBeLessThan(p.warn); expect(p.warn).toBeLessThan(v.warn);
  });
});

describe('a dogfight', () => {
  /** One fighter this far ahead of you (behind if negative), everything else out of the way. */
  const fight = (ahead: number) => {
    const m = new Duel(3, undefined, 'pilot', false, 1), s = high(-90000), b = m.fighters[0];
    m.known[0].side = 'hostile'; b.pos = v3(-90000, 9000, -ahead); b.vel = v3(0, 0, -230); m.pick(0);
    return { m, s, b };
  };
  it('shows what is ahead, and only remembers what has gone behind the tail', () => {
    const { m, s, b } = fight(3000);
    m['observe'](s, 1); expect(m.fix(s)).toMatchObject({ source: 'VISUAL' }); expect(m.traces.filter(t => t.id === 0)).toHaveLength(0);
    b.pos = v3(-90000, 9000, 3000); m.time += 2; m['observe'](s, 1);
    expect(m.fix(s)).toMatchObject({ source: 'SEARCH', pos: { z: -3000 } }); expect(m.others(s).some(o => o.id === 0)).toBe(false); expect(m.traces.find(t => t.id === 0)).toMatchObject({ chosen: true });
    // It stays chosen, and the next report has it again.
    expect(m.selected).toBe(0); m.time += 1; m['refresh'](Infinity);
    const f = m.fix(s)!; expect(f).toMatchObject({ source: 'GROUND', pos: { z: 3000 } });
    expect(sourceWord(gather(m.radar, m.others(s), f, 0)[0], s)).toBe('REPORTED');
  });
  it('knows who sneaks up from behind, but not who is in view or not after you', () => {
    const { m, s, b } = fight(-3000);
    b.plan = 'attack'; expect(m.stalker(s)).toMatchObject({ clock: 6 });
    b.plan = 'leave'; expect(m.stalker(s)).toBeNull();
    b.plan = 'attack'; b.pos = v3(-90000, 9000, -3000); expect(m.stalker(s)).toBeNull();
    b.pos = v3(-90000, 9000, 20000); expect(m.stalker(s)).toBeNull();
  });
  it('has somebody call it out by radio, sooner on Cadet than on Veteran', () => {
    const first = (['cadet', 'veteran'] as const).map(level => {
      const run = new Sortie({ kind: 'duel', seed: 3, level }, loadout(4)), m = run.mission as Duel, s = high(-90000);
      for (let i = 0; i < 60 * 9; i++) {
        s.pos = v3(-90000, 9000, 0); m.fighters.forEach(b => { b.pos = v3(-90000, 9000, 2500); b.vel = v3(0, 0, -230); b.plan = 'attack'; b.missiles = 0; b.nextShot = Infinity; });
        run.step(s, STEP);
        if (run.radio.log.some(c => /^Fighter behind you, .*o'clock.*, \d km$/.test(c.text))) return i * STEP;
      }
      return Infinity;
    });
    expect(first[0]).toBeLessThan(2.5); expect(first[1]).toBeGreaterThan(LEVELS.veteran.warn - 0.1); expect(first[1]).toBeLessThan(9);
  });
  it('is written on the screen on the practice range, which has no radio', () => {
    const m = new Range('fighters', 'cadet'), s = high(-90000); m.place(s);
    const said = new Set<string>();
    for (let i = 0; i < 180; i++) { m.migs.fighters.forEach(b => { b.pos = v3(s.pos.x - 2500, s.pos.y, s.pos.z); b.vel = v3(200, 0, 0); b.plan = 'attack'; b.missiles = 0; b.nextShot = Infinity; }); m.step(s, STEP); said.add(m.news); m.news = ''; }
    expect([...said].some(t => t.startsWith('Fighter behind you'))).toBe(true);
  });
});

describe('aircraft in other missions', () => {
  it('follow the same rule: bombers, escorts, helicopters, and fighters over an airfield', () => {
    const bear = new BearHunt(2), s = high(-90000);
    expect(bear['sizeOf'](bear.prize)).toBe('bomber'); expect(bear['sizeOf'](0)).toBe('fighter'); expect(bear['sizeOf'](bear.prize + 1)).toBe('drone');

    const visit = new Intercept(1, true); visit.bomber.pos = v3(-90000, 9000, 6000);
    visit['picture'].watch(s, visit['planes'], none, 0, 1); expect(visit.fix(s).source).toBe('GROUND');
    visit.bomber.pos = v3(-90000, 9000, -10000); expect(visit.fix(s).source).toBe('VISUAL'); expect(visit.fix(s)).not.toHaveProperty('side');

    const field = new Airfield(2), n = field.targets.length; field.scramble.off(0, v3(-90000, 8996, 3000), v3(0, 0, -100));
    expect(field.others(s).some(o => o.id === n)).toBe(false); expect(field.traces.map(t => t.id)).toEqual([n]);
    field.scramble.fighters[0].pos = v3(-90000, 9000, -3000); expect(field.others(s).filter(o => o.id === n)).toHaveLength(1);

    const hornets = new Hornets(2), k = hornets.targets.length; hornets.hunters.come(0, v3(-90000, 8996, 3000), v3(0, 0, -1));
    expect(hornets.others(s).some(o => o.id === k)).toBe(false); expect(hornets.traces.map(t => t.id)).toEqual([k]);

    const front = new Advance(2), f = front.flyers[0], id = front.targets.length + f.id; f.gone = ''; f.pos = v3(-90000, 9000, 2000);
    expect(front.others(s).some(o => o.id === id)).toBe(false); f.pos = v3(-90000, 9000, -2000); expect(front.others(s).some(o => o.id === id)).toBe(true);
  });
});
