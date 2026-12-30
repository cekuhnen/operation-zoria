import type { Nation } from '../sim/nation';
import type { Shape, Surface } from './shape';

const WHITE = 0xe3e6e4;
/** Stripes of a Nordic flag from the pole outwards and from the bottom up, in the flag's own units, and its colours: field, cross, and the inner cross if it has one. */
interface Cross { across: number[]; up: number[]; hues: number[] }
export const CROSSES: Record<Exclude<Nation, 'ukraine'>, Cross> = {
  sweden: { across: [5, 2, 9], up: [4, 2, 4], hues: [0x1f5fa8, 0xf0c93a] },
  norway: { across: [6, 1, 2, 1, 12], up: [6, 1, 2, 1, 6], hues: [0xb5303a, WHITE, 0x20386b] },
  finland: { across: [5, 3, 10], up: [4, 3, 4], hues: [WHITE, 0x1f4e94] },
};
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);

/**
 * A small flag on a swept fin, upright although the fin leans back, with its pole side towards the nose (-z).
 * `z` is its front edge, `y` its lower edge, `high` its height, all in metres.
 */
export function flag(b: Shape, fin: Surface, nation: keyof typeof CROSSES, z: number, y: number, high: number) {
  const { across, up, hues } = CROSSES[nation], k = high / sum(up);
  const foot = fin(0, 0), heel = fin(1, 0), tip = fin(0, 1), back = fin(1, 1), mix = (p: number, q: number, t: number) => p + (q - p) * t;
  const upright: Surface = (at, h, lift) => { const v = (h - foot[1]) / (tip[1] - foot[1]), front = mix(foot[2], tip[2], v); return fin((at - front) / (mix(heel[2], back[2], v) - front), v, lift); };
  // Every field is laid once, so that no colour lies on top of another and flickers from far away.
  let from = z;
  across.forEach((wide, i) => {
    let low = y;
    up.forEach((tall, j) => {
      const deep = (n: number, of: number) => Math.min(n, of - 1 - n);
      b.patch(upright, from, from + wide * k, low, low + tall * k, hues[Math.max(deep(i, across.length), deep(j, up.length))], { nu: Math.ceil(wide / 3), lift: 0.02 });
      low += tall * k;
    });
    from += wide * k;
  });
}
