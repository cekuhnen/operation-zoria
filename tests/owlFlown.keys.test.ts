import { beforeAll, expect, it } from 'vitest';
import { useRegion } from './heights';
import { ends } from './owlPilot';

beforeAll(() => useRegion('gotland'));
it('can be won with keys, a quarter of a second late', () => { const r = ends(12, 'pilot', { how: 'look', two: true, keys: true }); expect(r.post, r.text).toBeGreaterThanOrEqual(9); }, 60000);
it('can be saved with keys without finding anything out', () => { const r = ends(12, 'pilot', { two: true, keys: true }); expect(r.saved, r.text).toBeGreaterThanOrEqual(6); }, 60000);
