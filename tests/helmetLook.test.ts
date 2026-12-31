import { describe, expect, it } from 'vitest';
import { Cockpit } from '../src/cockpit/cockpit';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { type Vec3, v3 } from '../src/sim/math';
import { Weapons } from '../src/sim/weapons';

const RED = '#ff6a4d', YELLOW = '#ffe45c';
/** Draw the lock on a fighter 100 pixels beside the cross, and write down each stroke with its colour. */
function lockMark(likeHud: boolean, lock: number) {
  const strokes: { color: string; shape: string; turn: number }[] = [], words: string[] = [];
  let shape = '', turn = 0;
  const c = {
    strokeStyle: '', fillStyle: '', lineWidth: 0, textAlign: '', setLineDash() {}, beginPath() { shape = ''; }, moveTo() {}, closePath() {},
    lineTo() { shape = 'diamond'; }, arc(_x: number, _y: number, _r: number, from: number, to: number) { shape = 'ring'; turn = to - from; },
    stroke() { strokes.push({ color: this.strokeStyle, shape, turn }); }, fillText(text: string) { words.push(text); },
  };
  const s = createFlight('air'), arms = new Weapons(loadout(4)), aim = { pos: v3(s.pos.x, s.pos.y, s.pos.z - 3000), vel: v3() };
  arms.lock = lock;
  const draw = (Cockpit.prototype as unknown as { seeker(...a: unknown[]): void }).seeker;
  draw.call({ likeHud }, c, s, { arms, aim, fix: aim, selected: 0 }, (_: Vec3) => ({ ahead: true, x: 1060, y: 540 }), 960, 540);
  return { strokes, words };
}

describe('the lock in the helmet', () => {
  it('is a yellow diamond with the helmet\'s own symbols', () => { expect(lockMark(false, 1).strokes).toMatchObject([{ color: YELLOW, shape: 'diamond' }]); });
  it('is the ring of the head-up display if the player wants that, and red once it is locked', () => {
    const { strokes, words } = lockMark(true, 1);
    expect(strokes).toMatchObject([{ color: RED, shape: 'ring' }]); expect(strokes[0].turn).toBeCloseTo(Math.PI * 2); expect(words[0]).toMatch(/LOCK$/);
  });
  it('closes the ring as the seeker settles', () => { const [ring] = lockMark(true, 0.5).strokes; expect(ring.turn).toBeCloseTo(Math.PI); expect(ring.color).not.toBe(RED); });
});
