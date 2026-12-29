import { describe, expect, it } from 'vitest';
import { AFTERMATH, Aftermath } from '../src/sim/aftermath';
import { v3 } from '../src/sim/math';

const body = (key: string, y = 100, dead = false) => ({ key, pos: v3(0, y, 0), dead });

describe('the view after a target was destroyed', () => {
  it('stays for a moment where a target blew up, then lets go', () => {
    const a = new Aftermath(), t = body('drone1');
    expect(a.watch(10, t, [t], [])).toBeNull();
    expect(a.watch(10.1, null, [], [])).toEqual(t.pos);
    expect(a.watch(10 + AFTERMATH.stay, null, [], [])).toEqual(t.pos);
    expect(a.watch(10.2 + AFTERMATH.stay, null, [], [])).toBeNull();
  });

  it('follows a wreck to the ground and stays at the impact', () => {
    const a = new Aftermath(), t = body('drone1', 1000);
    a.watch(0, t, [t], []);
    for (let s = 1; s <= 10; s++) expect(a.watch(s, null, [body('drone1', 1000 - s * 100, true)], ['drone1'])?.y).toBe(1000 - s * 100);
    expect(a.watch(12.9, null, [], [])?.y).toBe(0);
    expect(a.watch(13, null, [], [])).toBeNull();
  });

  it('does not follow a long fall for ever', () => {
    const a = new Aftermath(), t = body('bear', 9000), w = body('bear', 8000, true);
    a.watch(0, t, [t], []);
    expect(a.watch(1, null, [w], ['bear'])).not.toBeNull();
    expect(a.watch(1 + AFTERMATH.fall, null, [w], ['bear'])).toBeNull();
  });

  it('goes on to the next target after the moment, also while the wreck falls', () => {
    const a = new Aftermath(), t = body('drone1'), next = body('drone2'), w = body('drone1', 50, true);
    a.watch(0, t, [t, next], []);
    expect(a.watch(1, next, [w, next], ['drone1'])).toEqual(w.pos);
    expect(a.watch(1 + AFTERMATH.stay, next, [w, next], ['drone1'])).toBeNull();
  });

  it('works for a target that stays standing as a burnt hull', () => {
    const a = new Aftermath(), t = body('tank'), hull = body('tank', 100, true);
    a.watch(0, t, [t], []);
    expect(a.watch(1, null, [hull], [])).toEqual(hull.pos);
    expect(a.watch(1 + AFTERMATH.stay, null, [hull], [])).toBeNull();
  });

  it('does not stay on a target that lives, was given up, or belongs to an earlier flight', () => {
    const a = new Aftermath(), t = body('drone1'), next = body('drone2');
    a.watch(50, t, [t, next], []);
    expect(a.watch(51, next, [t, next], [])).toBeNull();
    expect(a.watch(52, next, [next], [])).toBeNull();
    expect(a.watch(1, null, [], [])).toBeNull();
    a.watch(2, t, [t], []); a.watch(3, null, [], []); a.clear();
    expect(a.at).toBeNull();
    expect(a.watch(3.1, null, [], [])).toBeNull();
  });
});
