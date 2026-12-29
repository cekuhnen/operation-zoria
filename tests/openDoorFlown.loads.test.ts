import { describe, expect, it } from 'vitest';
import { OPEN_LOADS } from '../src/sim/openDoor';
import { wins } from './openDoorPilot';

describe('Open door, flown by a fair pilot', () => {
  it('can be won with every suggested load', () => { for (const p of OPEN_LOADS.slice(1)) { const r = wins('pilot', 10, { load: p.name }); expect(r.n, `${p.name}\n${r.text}`).toBeGreaterThanOrEqual(3); } }, 90000);
});
