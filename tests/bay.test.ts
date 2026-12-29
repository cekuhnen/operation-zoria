import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { ArmingBay, POD_AT } from '../src/render/bay';
import { chiefSays } from '../src/screens/chief';
import { KINDS, type Loadout, PRESETS, loadout, standardLoad } from '../src/sim/loadout';

const rails = (l: Loadout) => l.rails.join();
/** Let the crew work until all is done; the seconds it took. */
function work(b: ArmingBay, most = 120) { let t = 0; while (!b.done && t < most) { b.step(1 / 30); t += 1 / 30; } return t; }

describe('arming shelter', () => {
  it('opens with nearly everything on the jet, and the crew brings the rest', () => {
    const b = new ArmingBay(), l = standardLoad('strike');
    b.open(l, 'evening');
    expect(b.mounted.rails.filter(Boolean).length).toBe(2);
    expect(work(b)).toBeLessThan(15);
    expect(rails(b.mounted)).toBe(rails(l));
  });
  it('ends with exactly what you chose, however often you change your mind', () => {
    const b = new ArmingBay(), all = PRESETS.strike!;
    b.open(standardLoad('strike'), 'day');
    for (const [i, p] of [...all, ...all].entries()) { b.choose({ rails: p.rails, pod: i % 2 > 0, full: i % 3 > 0 }); for (let k = 0; k < 40; k++) b.step(1 / 30); }
    const last = { rails: all[1].rails, pod: true, full: true };
    b.choose(last);
    expect(work(b)).toBeLessThan(75);
    expect(b.mounted).toEqual({ rails: last.rails, pod: true });
    expect(Array.from({ length: POD_AT + 1 }, (_, i) => b.busy(i)).some(Boolean)).toBe(false);
  });
  it('ends its floor in the doorway, where the ground outside begins at the same height', () => {
    let far = -99;
    new ArmingBay()['hall'].traverse(o => { const p = (o as Mesh).geometry?.getAttribute('position'); if (p) for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.03 && Math.abs(p.getX(i)) < 9.01) far = Math.max(far, p.getZ(i)); });
    // The door posts stand 7 cm outside.
    expect(far).toBeGreaterThan(10.4); expect(far).toBeLessThan(10.6);
  });
  it('shows everything at once when motion is off', () => {
    const b = new ArmingBay(); b.still = true;
    b.open(loadout(0), 'night'); b.choose({ ...loadout(8), pod: true, full: true });
    expect(b.done).toBe(true); expect(b.mounted.pod).toBe(true); expect(rails(b.mounted)).toBe(rails(loadout(8)));
  });
});

it('gives the crew chief a line for every mission and load', () => {
  for (const k of KINDS) for (const l of [standardLoad(k), loadout(0), ...(PRESETS[k] ?? []).map(p => ({ rails: p.rails, pod: false }))]) for (const full of [true, false]) expect(chiefSays(k, l, full, 8)).toMatch(/^[A-Z].{10,90}[.?]$/);
  expect(chiefSays('duel', loadout(0), false, 9)).toMatch(/cannon/);
  expect(chiefSays('intercept', loadout(0), false, 9)).toMatch(/No weapons/);
});
