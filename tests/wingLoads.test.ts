import { beforeAll, describe, expect, it } from 'vitest';
import { Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { KINDS, type Kind, RAILS, type Store, WING_LOADS, choices, hung, inWords, isArmed, loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Rescue } from '../src/sim/rescue';
import { Sortie } from '../src/sim/sortie';
import { Strike } from '../src/sim/strike';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const go = (kind: Kind) => new Sortie({ kind, seed: 4, level: 'pilot', wing: true }, loadout(4));

describe('what Two carries', () => {
  it('has a load for every armed mission, made of weapons you could take too, and room for it', () => {
    for (const kind of KINDS) {
      const c = WING_LOADS[kind];
      expect(!!c, kind).toBe(isArmed(kind));
      if (!c) continue;
      const kinds = Object.keys(c) as Store[], useful = new Set(RAILS.flatMap((_, i) => choices(kind, i))), rails = hung(c).rails;
      for (const w of kinds) { expect(useful.has(w), `${kind} ${w}`).toBe(true); expect(rails.filter(r => r === w).length, `${kind} ${w}`).toBe(c[w]); }
    }
  });
  it('hangs under the jet from the start, and the orders menu tells what is left', () => {
    const run = go('strike'), w = run.wing!, s = createFlight('air');
    expect(w.left).toEqual({ arm: 2, ag: 2 });
    expect(run.orders(s).state).toContain('2 radar hunters and 2 ground missiles left');
    w.missiles = 1; expect(w.left).toEqual({ arm: 1, ag: 0 });
    expect(inWords(w.left)).toBe('1 radar hunter');
    expect(go('escorts').wing!.missiles).toBe(0);
  });
  it('sends a radar hunter at the radar and a ground missile at a launcher', () => {
    const fires = (what: string) => {
      const run = go('strike'), m = run.mission as Strike, w = run.wing!, s = createFlight('air'), i = m.sites.findIndex(t => t.what === what), t = m.sites[i];
      m.selected = i; w.pos = v3(t.pos.x, t.pos.y + 900, t.pos.z + 4500); w.vel = v3(0, -30, -200);
      s.pos = v3(t.pos.x, t.pos.y + 6000, t.pos.z + 30000); s.vel = v3(0, 0, -1);
      run.give('target');
      for (let n = 0; n < 60 * 15 && !m.weapons.flying.length; n++) { w.damage.fire = null; run.step(s, STEP); }
      return m.weapons.flying[0]?.kind;
    };
    expect(fires('radar')).toBe('arm');
    expect(fires('launcher')).toBe('ag');
  });
  it('fires a radar missile from far away only at what is certainly an enemy', () => {
    const shot = (known: boolean) => {
      const run = go('duel'), m = run.mission as Duel, w = run.wing!, s = createFlight('air');
      s.pos = v3(-15000, 4000, 9000); s.vel = v3(0, 0, -200);
      m.fighters.forEach((b, i) => { b.pos = v3(-15000 + i * 2000, 4000, -13000); b.vel = v3(0, 0, 10); b.missiles = 0; });
      w.pos = v3(-15000, 4000, -4500); w.vel = v3(0, 0, -220);
      if (known) m.fighters.forEach((_, i) => { (m as unknown as { known: { side: string }[] }).known[i].side = 'hostile'; });
      w.command(true, undefined, false, m.hunt);
      for (let n = 0; n < 60 * 7 && !m.weapons.flying.length; n++) run.step(s, STEP);
      return m.weapons.flying[0]?.kind;
    };
    expect([shot(true), shot(false)]).toEqual(['rdr', undefined]);
  });
  it('leaves the helicopters to you in the rescue, unless you say so', () => {
    useRegion('border');
    const m = new Rescue(1, loadout(4)), n = m.targets.length;
    m.carries = WING_LOADS.rescue!;
    Object.assign(m.flyers[0], { gone: '', state: 'in', pos: v3(0, 2000, 0) });
    expect(m.hunt.targets[n] ?? null).toBeNull();
    expect(m.hunt.one(n)).toBeTruthy();
    useRegion('carpathians');
  });
});
