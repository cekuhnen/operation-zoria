import { expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { fly } from './raidPilot';

it('the ghost train can be won with every suggested loadout', () => {
  for (const p of PRESETS.ghost!) expect([1, 2, 3, 4, 5, 6].filter(n => fly('ghost', n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(0);
}, 60000);
