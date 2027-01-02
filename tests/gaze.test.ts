import { beforeEach, describe, expect, it } from 'vitest';
import { forTouch } from '../src/input/wording';
import type { BorderRaid } from '../src/sim/border';
import { Airfield } from '../src/sim/airfield';
import { Depot } from '../src/sim/depot';
import { type Flight, createFlight } from '../src/sim/flight';
import { GAZE } from '../src/sim/gaze';
import { Ghost } from '../src/sim/ghost';
import { loadout } from '../src/sim/loadout';
import { type Vec3, fromHeadingPitch, v3 } from '../src/sim/math';
import { clearLine } from '../src/sim/radar';
import { RadarHunt } from '../src/sim/radarHunt';
import { aheadOf } from '../src/sim/searchCamera';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

/** So far away with the target 80 degrees off the nose: too far to the side for eyes to notice it, but not for the camera. */
function beside(p: Vec3, far: number): Flight {
  const s = createFlight('air');
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, x = p.x + Math.sin(a) * far * 0.9, z = p.z - Math.cos(a) * far * 0.9;
    s.pos = v3(x, p.y + far * 0.436, z); s.att = fromHeadingPitch(a + Math.PI + 80 * Math.PI / 180, 0); s.vel = v3(0, 0, 0);
    if (s.pos.y > groundHeight(x, z) + 50 && clearLine(s.pos, v3(p.x, p.y + 3, p.z))) return s;
  }
  throw new Error('no place to look from');
}
const look = (sense: () => void, seconds: number) => { for (let t = 0; t < seconds - 0.01; t += 0.2) sense(); };
/** The mission's own look, five times a second. */
const sense = (m: BorderRaid, s: Flight) => () => m['watch'](s, 0.2);

describe('finding ground targets with the camera in your hands', () => {
  describe('in the hidden depot', () => {
    beforeEach(() => useRegion('border'));
    it('finds a bay after a second, which may then be chosen, but checks it only from the usual distance', () => {
      const m = new Depot(3), t = m.targets.find(t => t.what === 'bay')!, s = beside(t.pos, 8500);
      look(sense(m, s), 3); expect(m.located(t)).toBe(false);
      m.camera = { ...t.pos }; look(sense(m, s), 0.6); expect(m.located(t)).toBe(false); expect(m.check(s)).toMatchObject({ word: 'CHECK', closer: 0 }); expect(m.under()).toBeNull();
      look(sense(m, s), 0.8); expect(m.located(t)).toBe(true); expect(m.news).toBe('Storage bay found. Q chooses it');
      expect(m.under()).toBe(t.id); expect(m.pick(t.id)).toBe(true);
      look(sense(m, s), 6); expect(t.known).toBe(false); expect(m.check(s)!.closer).toBeGreaterThan(2000);
      const near = beside(t.pos, 5000); look(sense(m, near), 3.4); expect(t.known).toBe(true); expect(m.check(near)!.word).toMatch(/FULL|EMPTY/);
    });
    it('checks what the cross is on, not the chosen bay somewhere else', () => {
      const m = new Depot(3), t = m.targets.find(t => t.what === 'bay')!, s = beside(t.pos, 5000);
      m['pinpoint'](t); m.pick(t.id); m.camera = v3(t.pos.x + 300, t.pos.y, t.pos.z + 300); look(sense(m, s), 5); expect(t.known).toBe(false);
      m.camera = null; look(sense(m, s), 4); expect(t.known).toBe(true);
    });
    it('sees no further than its range, and further with the sensor pod', () => {
      for (const [pod, far, finds] of [[false, 12000, false], [true, 12000, true], [true, 16000, false]] as const) {
        const m = new Depot(3, loadout(4, pod, 'mk')), t = m.targets.find(t => t.what === 'bay')!, s = beside(t.pos, far);
        m.camera = { ...t.pos }; look(sense(m, s), 2); expect(m.located(t), `${far} ${pod}`).toBe(finds);
        if (!finds) expect(m.check(s)!.closer).toBeCloseTo(far - (pod ? GAZE.pod : GAZE.range), -2);
      }
    });
    it('finds nothing where the cross only passes by, and nothing in missions without a search', () => {
      const m = new Depot(3), t = m.targets.find(t => t.what === 'bay')!, s = beside(t.pos, 8500);
      for (let i = 0; i < 10; i++) { m.camera = i % 2 ? { ...t.pos } : v3(t.pos.x + 200, t.pos.y, t.pos.z); look(sense(m, s), 0.6); }
      expect(m.located(t)).toBe(false);
      expect(new Airfield(1).searches).toBe(false);
    });
  });
  it('finds the hidden train from further away than a glance, but not from everywhere', () => {
    useRegion('border');
    for (const [far, finds] of [[6000, true], [9800, false]] as const) {
      const m = new Ghost(4); m['moving'] = false; m['speed'].fill(0);
      const t = m.launcher, s = beside(t.pos, far); m['at_'] = s.pos;
      look(sense(m, s), 3); expect(m.found).toBe(false);
      m.camera = { ...t.pos }; look(sense(m, s), 1.6); expect(m.found, `${far}`).toBe(finds); expect(t.known).toBe(false);
      if (finds) expect(m.finder).toBe('you'); else expect(m.check(s)!.closer).toBeGreaterThan(0);
    }
  });
  it('finds a silent radar in the mountains', () => {
    useRegion('carpathians');
    const m = new RadarHunt(2), u = m.units.find(u => u.what === 'radar' && !u.radar)!, s = beside(u.pos, 7000), see = () => m['sense'](s);
    look(see, 3); expect(m.found(u.id)).toBe(false);
    m.camera = { ...u.pos }; look(see, 1.4); expect(m.found(u.id)).toBe(true); expect(u.by).toBe('CAMERA'); expect(m.under()).toBe(u.id); expect(m.check(s)!.word).toBe(u.name);
  });
  it('finds launchers, guns and the radar of the ground strike, but leaves the ships alone', () => {
    useRegion('carpathians');
    for (const what of ['launcher', 'gun', 'radar', 'depot'] as const) {
      const m = new Strike(1, undefined, 'pilot', { site: 0 }), t = m.sites.find(t => t.what === what)!, s = beside(t.pos, 9500);
      expect(m.found(t.id)).toBe(false); m.camera = { ...t.pos }; look(() => m['sense'](s), 1.4);
      expect(m.found(t.id), what).toBe(true); expect(m.under()).not.toBeNull(); expect(m.check(s)!.word).not.toBe('CHECK');
    }
    useRegion('gotland'); expect(new Strike(1, undefined, 'pilot', {}, true).searches).toBe(false);
  });
});
it('begins on the ground ahead of you, wherever the nose points', () => {
  useRegion('border');
  for (const pitch of [-0.6, 0, 0.9]) for (const up of [150, 2500, 9000]) {
    const s = createFlight('air'); s.pos = v3(40000, groundHeight(40000, -30000) + up, -30000); s.att = fromHeadingPitch(0.5, pitch);
    const p = aheadOf(s), x = p.x - s.pos.x, z = p.z - s.pos.z; expect((x * Math.sin(0.5) - z * Math.cos(0.5)) / Math.hypot(x, z)).toBeGreaterThan(0.999); expect(p.y).toBeCloseTo(Math.max(0, groundHeight(p.x, p.z)), 3);
  }
});
it('is explained for a touch screen without naming a key', () => {
  for (const t of ['Arrow keys move the camera, + and - zoom. Shift+F ends', 'Click in the picture to move the camera, + and - zoom. Shift+O circles, Shift+F ends']) expect(forTouch(t)).not.toMatch(/Shift|arrow|Click/i);
});
