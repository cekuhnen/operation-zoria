import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { KINDS, type Kind, WING_LOADS, isArmed, loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Sortie, placeOf } from '../src/sim/sortie';
import { groundHeight } from '../src/sim/terrain';
import type { Hunt, Wingman } from '../src/sim/wingman';
import type { Carry } from '../src/sim/loadout';
import { useRegion } from './heights';

type Any = { hunt: Hunt; alive(): ({ pos: { x: number; y: number; z: number } } | null)[]; offers(i: number): boolean; wings: Wingman[]; flyers?: { seen: number }[]; boats?: { seen: number }[] };
/** A mission with Two a few kilometres from target `i`, and you far away. Nothing hurts Two. */
function near(kind: Kind, i: number, load: Carry = {}) {
  const task = { kind, seed: 1, level: 'pilot' as const, wing: true };
  useRegion(placeOf(task));
  const run = new Sortie(task, loadout(4)), m = run.mission as unknown as Any, s = createFlight('air'), two = run.wing!, at = m.alive()[i]!.pos;
  Object.assign(s, { flown: true, onGround: false, pos: v3(at.x, 9000, at.z + 30000), vel: v3(0, 0, -200) });
  two.pos = v3(at.x + 800, Math.max(at.y, groundHeight(at.x, at.z + 4000)) + 500, at.z + 4000); two.vel = v3(0, 0, -200);
  two.load(load); two.hit = () => {}; two.damage.harm = () => false;
  run.wings.splice(1); m.wings.splice(1);
  for (const q of [...(kind === 'low' ? m.flyers! : []), ...(m.boats ?? [])]) q.seen = 1e9;
  const order = () => two.tell('target', { hunt: m.hunt, mark: i, look: null });
  let low = Infinity;
  const fly = (seconds: number) => { for (let k = 0; k < seconds * 60 && two.order === 'target'; k++) { run.step(s, STEP); low = Math.min(low, two.pos.y - groundHeight(two.pos.x, two.pos.z)); } return low; };
  return { run, m, two, order, fly, gone: () => !m.alive()[i] };
}

describe('whatever you give Two as a target', () => {
  it('is taken in every armed mission: by what it carries, and by the cannon alone wherever rounds do not bounce off', () => {
    const empty: Kind[] = [];
    for (const kind of KINDS.filter(isArmed)) {
      const first = near0(kind);
      if (first < 0) { empty.push(kind); continue; }
      const { m, two } = near(kind, first), h = m.hunt, all = m.alive();
      all.forEach((t, i) => {
        if (!t) return;
        two.load({}); expect(two.takes(h, i), `${kind} ${i} cannon`).toBe(!h.tough?.(i));
        two.load(WING_LOADS[kind]!); expect(two.takes(h, i), `${kind} ${i} ${JSON.stringify(two.left)}`).toBe(true);
      });
    }
    // Here nothing has been found at the start.
    expect(empty).toEqual(['rooks', 'shadow']);
  }, 30000);
  it('falls to the cannon: vehicles, a tank from behind, ships, parked jets, helicopters, drones, boats', () => {
    for (const [kind, i] of [['column', 0], ['column', 2], ['strike', 0], ['ships', 0], ['airfield', 0], ['train', 13], ['rescue', 4], ['raid', 0], ['low', 0], ['boats', 0], ['hornets', 3]] as [Kind, number][]) {
      const { order, fly, gone, two } = near(kind, i);
      order(); expect(two.order, `${kind} ${i}`).toBe('target');
      expect(fly(150), `${kind} ${i} height`).toBeGreaterThan(25); expect(gone(), `${kind} ${i}, ${two.rounds} rounds left`).toBe(true);
    }
  }, 30000);
  it('falls to the cannon in the air too, a fighter with only ground missiles on the rails', () => {
    const { order, fly, gone, two } = near('duel', 0, { ag: 2 });
    order(); fly(150); expect(gone()).toBe(true); expect(two.left.ag).toBe(2);
  }, 30000);
  it('wounds a large bomber, even if it takes more than one cannon to bring it down', () => {
    const { order, fly, two, m } = near('bear', 3), frame = (m as unknown as { bear: { frame: { faults: string[] } } }).bear.frame;
    order(); fly(150); expect(two.rounds).toBe(0); expect(frame.faults.length).toBeGreaterThan(0);
  }, 30000);
  it('is never one of our own Su-25s, and every other one', () => {
    useRegion(placeOf({ kind: 'rooks' }));
    const run = new Sortie({ kind: 'rooks', seed: 1, level: 'pilot', wing: true }, loadout(4)), m = run.mission as unknown as { hunt: Hunt; time: number; rooks: { gone: unknown; ours: boolean; seen: number }[] }, s = createFlight('air'), two = run.wing!;
    let ours = 0, theirs = 0;
    for (let k = 0; k < 900 * 60 && !(ours && theirs); k++) {
      s.pos = v3(0, 9000, 0); s.vel = v3(0, 0, -200); run.step(s, STEP);
      if (k % 600) continue;
      two.load({}); m.rooks.forEach((b, i) => { if (b.gone) return; b.seen = m.time; expect(two.takes(m.hunt, i)).toBe(!b.ours); if (b.ours) ours++; else theirs++; });
    }
    expect(theirs).toBeGreaterThan(0);
  }, 30000);
  it('is refused only where rounds bounce off and nothing else is left, and Two says why', () => {
    const { run, two, order } = near('bridge', 0);
    order(); expect(two.order).toBe('join'); expect(run.radio.log.some(l => l.text.includes('I need a missile or a bomb for that one'))).toBe(true);
  });
});
/** The first thing there is to attack. */
function near0(kind: Kind) { const task = { kind, seed: 1, level: 'pilot' as const, wing: true }; useRegion(placeOf(task)); return (new Sortie(task, loadout(4)).mission as unknown as Any).alive().findIndex(Boolean); }
