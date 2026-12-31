import { beforeAll, expect, it } from 'vitest';
import { useRegion } from './heights';
import { ends } from './owlPilot';

beforeAll(() => useRegion('gotland'));
it('rewards whoever looks at what seems odd', () => {
  const look = ends(12, 'pilot', { how: 'look', two: true }), guard = ends(12, 'pilot', { two: true });
  expect(look.found).toBe(12);
  expect(look.post, look.text).toBeGreaterThanOrEqual(10);
  expect(guard.found).toBe(0);
  expect(guard.saved, guard.text).toBeGreaterThanOrEqual(7);
  expect(look.post).toBeGreaterThan(guard.post);
}, 90000);
it('lets Two do the looking', () => { const r = ends(12, 'pilot', { how: 'send', two: true }); expect(r.found).toBe(12); expect(r.post, r.text).toBeGreaterThanOrEqual(8); }, 60000);
