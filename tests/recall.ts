import type { Fix } from '../src/sim/intercept';
import { v3 } from '../src/sim/math';

/**
 * A pilot who loses an aircraft from sight still knows which way it was going, and turns after it. The displays only show where it was,
 * so test pilots who follow the mark by the letter would fly to an empty place. Give this every fix in turn.
 */
export function recaller() {
  let vel = v3();
  return <T extends Fix | null>(f: T): T => {
    if (!f) return f;
    if (f.source !== 'SEARCH' || !f.mark) { vel = f.vel; return f; }
    const t = Math.min(f.mark.age, 10);
    return { ...f, pos: v3(f.pos.x + vel.x * t, f.pos.y + vel.y * t, f.pos.z + vel.z * t), vel };
  };
}
