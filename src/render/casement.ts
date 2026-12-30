import type { Kind, Stuff } from './matter';

/** The opening in the wall, and where the middle of the window lies in it. */
export interface Opening { left: number; right: number; low: number; high: number; z: number }

const FRAME = 0x4d5856, SASH = 0x5a6663, SEAL = 0x15181a, SPACER = 0xa9afb0, STEEL = 0x9aa1a3, SNOW = 0x76757c, CRUST = 0x666670;
/** Half the width of the outer frame, of a post, and of the bars of a sash. */
const EDGE = 0.03, POST = 0.018, BAR = 0.019;
/** How far the outer frame and the sashes stand out towards the room from the middle of the window. */
const FLUSH = 0.035, PROUD = 0.046;

/**
 * A steel window of three panes. The outer two are sashes that open into the room, each with hinges at the wall and a handle at the post;
 * the middle one is fixed. The snow on the ledge outside goes to what shines by itself, for no lamp of the room reaches it. Every pane is double glass between a rubber seal and screwed strips.
 */
export function casement(b: Stuff, glow: Stuff, { left, right, low, high, z }: Opening) {
  const third = (right - left) / 3, posts = [left + third, right - third], of = (k: Kind, draw: () => void) => b.of(k, draw);
  /** Four bars round an opening, inside its edges. */
  const ring = (x0: number, x1: number, y0: number, y1: number, half: number, at: number, deep: number, hue: number, bevel = 0) => {
    for (const x of [x0 + half, x1 - half]) b.box(x, at, half, y0, y1, deep, hue, undefined, bevel);
    for (const y of [y0, y1 - half * 2]) b.box((x0 + x1) / 2, at, (x1 - x0) / 2 - half * 2, y, y + half * 2, deep, hue, undefined, 0);
  };
  const screw = (x: number, y: number, face: number, r = 0.0042) => { b.drum('z', [x, y, face], -0.001, 0.0014, r, STEEL, 12); b.box(x, face + 0.0015, r * 0.75, y - 0.0005, y + 0.0005, 0.0002, SEAL, undefined, 0); };

  of('enamel', () => {
    ring(left, right, low, high, EDGE, z, FLUSH, FRAME, 0.004);
    for (const x of posts) { b.box(x, z, POST, low + EDGE * 2, high - EDGE * 2, FLUSH, FRAME, undefined, 0.004); }
  });
  const y0 = low + EDGE * 2, y1 = high - EDGE * 2, panes: [number, number, -1 | 0 | 1][] = [[left + EDGE * 2, posts[0] - POST, -1], [posts[0] + POST, posts[1] - POST, 0], [posts[1] + POST, right - EDGE * 2, 1]];
  for (const [x0, x1, side] of panes) {
    // A sash lies in the frame with a thin dark joint round it. The fixed pane sits in the frame itself.
    const gap = side ? 0.003 : 0, inset = side ? gap + BAR * 2 : 0;
    if (side) {
      of('rubber', () => ring(x0, x1, y0, y1, gap / 2, z, FLUSH - 0.004, SEAL));
      of('enamel', () => ring(x0 + gap, x1 - gap, y0 + gap, y1 - gap, BAR, z + 0.008, PROUD - 0.008, SASH, 0.004));
    }
    const a = x0 + inset, c = x1 - inset, d = y0 + inset, e = y1 - inset;
    of('enamel', () => ring(a, c, d, e, 0.006, z + 0.02, 0.009, side ? SASH : FRAME, 0.002));
    of('rubber', () => ring(a, c, d, e, 0.0085, z + 0.002, 0.009, SEAL));
    of('metal', () => {
      ring(a, c, d, e, 0.0105, z - 0.004, 0.004, SPACER);
      const n = 3; for (let k = 0; k <= n; k++) { const x = a + 0.03 + (c - a - 0.06) * k / n; for (const y of [d + 0.006, e - 0.006]) screw(x, y, z + 0.029, 0.003); }
    });
    if (!side) continue;
    // Hinges at the wall: a pin in three knuckles, with a plate on the frame and one on the sash
    const hx = side < 0 ? x0 + gap / 2 : x1 - gap / 2, tilt = -side;
    for (const y of [y0 + 0.12, y1 - 0.2]) {
      of('metal', () => {
        for (let k = 0; k < 3; k++) b.drum('y', [hx, y + k * 0.0275, z + PROUD + 0.005], 0, 0.0262, 0.0075, STEEL, 18);
        b.box(hx + tilt * 0.017, z + PROUD + 0.001, 0.016, y + 0.004, y + 0.076, 0.0014, STEEL, undefined, 0); b.box(hx - tilt * 0.017, z + FLUSH + 0.004, 0.015, y + 0.004, y + 0.076, 0.0055, STEEL, undefined, 0);
        for (const q of [0.018, 0.062]) screw(hx + tilt * 0.02, y + q, z + PROUD + 0.0026, 0.0032);
      });
    }
    // The handle: a plate screwed to the bar of the sash, a neck out of it, and a lever that hangs down when the window is shut
    const x = side < 0 ? x1 - gap - BAR : x0 + gap + BAR, face = z + PROUD, y = 1.47;
    of('metal', () => {
      b.box(x, face + 0.003, 0.0135, y - 0.05, y + 0.05, 0.0035, STEEL, undefined, 0.0015); for (const q of [-0.04, 0.04]) screw(x, y + q, face + 0.0066, 0.0038);
      b.lathe('z', [x, y, face], [[0.006, 0.0125], [0.012, 0.0125], [0.015, 0.0095], [0.034, 0.009], [0.036, 0.0105], [0.052, 0.0105], [0.055, 0.008], [0.056, 0]], STEEL, 24);
      b.lathe('y', [x, y, face + 0.044], [[-0.125, 0], [-0.1235, 0.0045], [-0.119, 0.0072], [-0.112, 0.0082], [-0.07, 0.0088], [-0.03, 0.0082], [-0.004, 0.0078]], STEEL, 24);
    });
  }
  // Screws that hold the frame in the wall, and outside a ledge of sheet metal with snow on it
  of('metal', () => { for (const x of [left + EDGE, right - EDGE]) for (const k of [0.12, 0.5, 0.88]) screw(x, low + (high - low) * k, z + FLUSH); });
  of('enamel', () => b.box((left + right) / 2, z - 0.13, (right - left) / 2, low - 0.03, low - 0.005, 0.11, FRAME, undefined, 0.004));
  for (let k = 0; k < 22; k++) { const w = (right - left) / 22, h = 0.022 + 0.012 * Math.sin(k * 1.1) + 0.006 * Math.sin(k * 2.7 + 1), q = 0.012 + 0.03 * (0.5 + 0.5 * Math.sin(k * 0.8 + 2)), n = 0.022 + 0.012 * Math.sin((k + 1) * 1.1) + 0.006 * Math.sin((k + 1) * 2.7 + 1), r = 0.012 + 0.03 * (0.5 + 0.5 * Math.sin((k + 1) * 0.8 + 2)); const x = left + k * w, i = z - 0.04, o = z - 0.2, f = low - 0.005;
    glow.quad([x, f + h, i], [x + w, f + n, i], [x + w, f + n * 0.8, o + r], [x, f + h * 0.8, o + q], SNOW); glow.quad([x, f + h * 0.8, o + q], [x + w, f + n * 0.8, o + r], [x + w, f, o - 0.01], [x, f, o - 0.01], CRUST); }
}
