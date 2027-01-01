import { solid } from './light';
import { Shape, placed } from './shape';

const STEEL = 0x7c8791, DARK = 0x24292d, YELLOW = 0xd8b34a;
/** From one step to the next, in metres. */
export const RISE = 0.31;
/** The ladder to the cockpit, on the jet's right: the canopy opens to the left. It leans on the sill with two padded hooks. */
const STEPS = 8, LADDER = { x: 1.33, z: -4.15, lean: 0.2, high: 2.78 };
export function ladder() {
  const b = new Shape(), { high } = LADDER;
  b.through(placed(LADDER.x, 0, LADDER.z, 0, 0, LADDER.lean), () => {
    for (const s of [-1, 1]) {
      b.box(0, s * 0.2, 0.034, 0.03, high, 0.013, YELLOW, undefined, 0.004); b.box(0, s * 0.2, 0.045, 0, 0.07, 0.022, DARK, undefined, 0.006);
      // Hand rails that go on above the last step, and the hooks over the sill
      b.rod([0.05, high - 1.0, s * 0.225], [0.09, high - 0.9, s * 0.235], 0.013, STEEL, 10); b.rod([0.09, high - 0.9, s * 0.235], [0.09, high - 0.08, s * 0.235], 0.013, STEEL, 10); b.rod([0.09, high - 0.08, s * 0.235], [0.02, high - 0.01, s * 0.21], 0.013, STEEL, 10);
      b.rod([0, high - 0.02, s * 0.2], [-0.13, high + 0.055, s * 0.2], 0.016, STEEL, 10); b.rod([-0.13, high + 0.055, s * 0.2], [-0.2, high + 0.0, s * 0.2], 0.022, DARK, 12);
      b.rod([-0.03, 1.75, s * 0.2], [-0.16, 1.75, s * 0.2], 0.012, STEEL, 8); b.drum('x', [-0.16, 1.75, s * 0.2], -0.03, 0.01, 0.034, DARK, 16);
    }
    // Flat steps with a ribbed grip
    for (let k = 1; k <= STEPS; k++) { const y = k * RISE; b.through(placed(0, y, 0, 0, 0, -LADDER.lean), () => { b.box(0.005, 0, 0.05, -0.012, 0.012, 0.19, STEEL, undefined, 0.003); for (let q = 0; q < 5; q++) b.box(-0.031 + q * 0.018, 0, 0.004, 0.012, 0.0165, 0.18, DARK, undefined, 0); }); }
    b.box(0.036, 0, 0.002, 1.5, 1.6, 0.1, 0xa63c2e, undefined, 0);
  });
  return solid(b.mesh());
}
