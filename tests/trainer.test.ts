import { describe, expect, it } from 'vitest';
import { SIGHT, TUBE } from '../src/render/trainer';

describe('the simulator in the ready room', () => {
  it('keeps its head-up display below the line from the eye to the big screen, where the menu is', () => {
    const eye = { y: (TUBE.low + TUBE.high) / 2, z: 0.5 }, t = (eye.z - SIGHT.z) / (eye.z - TUBE.z);
    expect(SIGHT.top).toBeLessThan(eye.y + (TUBE.low - eye.y) * t);
  });
});
