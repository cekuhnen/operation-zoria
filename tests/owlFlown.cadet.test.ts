import { beforeAll, expect, it } from 'vitest';
import { useRegion } from './heights';
import { ends } from './owlPilot';

beforeAll(() => useRegion('gotland'));
it('is easy for a cadet who stays with the radar plane', () => { const r = ends(12, 'cadet', { two: true }); expect(r.saved, r.text).toBeGreaterThanOrEqual(11); expect(r.post, r.text).toBeGreaterThanOrEqual(9); }, 60000);
it('is easy with keys as well', () => { const r = ends(12, 'cadet', { two: true, keys: true }); expect(r.saved, r.text).toBeGreaterThanOrEqual(8); }, 60000);
it('is lost by staying at home', () => { const r = ends(4, 'cadet', { how: 'away' }); expect(r.lost, r.text).toBe(4); }, 60000);
