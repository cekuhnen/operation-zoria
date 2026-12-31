import { expect, it } from 'vitest';
import type { Ghost } from '../src/sim/ghost';
import { fly, say } from './raidPilot';

it('a simulated pilot with Two finds the ghost train and destroys the launcher on pilot', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => fly('ghost', n, 'pilot'));
  expect(all.filter(r => r.m.phase === 'home').length, all.map(say).join('\n')).toBeGreaterThanOrEqual(8);
  expect(all.every(r => (r.m as unknown as Ghost).found)).toBe(true);
}, 60000);
