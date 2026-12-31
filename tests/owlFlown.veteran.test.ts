import { beforeAll, expect, it } from 'vitest';
import { useRegion } from './heights';
import { ends } from './owlPilot';

beforeAll(() => useRegion('gotland'));
it('is hard but fair for a veteran who looks', () => { const r = ends(12, 'veteran', { how: 'look', two: true }); expect(r.post, r.text).toBeGreaterThanOrEqual(6); }, 60000);
it('punishes whoever goes after the bait', () => { const r = ends(12, 'veteran', { how: 'chase', two: true }); expect(r.lost, r.text).toBeGreaterThanOrEqual(5); }, 60000);
