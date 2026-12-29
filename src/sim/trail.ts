import { type Vec3, dot, len, norm, scale, v3 } from './math';

/** Close behind a wing the true curve of a turn is too slight to see, so it is drawn `much` times stronger there,
 * less with every `reach` metres, and true further back. Seen from between `near` and `far` metres away it eases into the true curve, which shows well enough from there. */
export const BEND = { much: 90, reach: 30, near: 60, far: 250 };
/** A point of a bent line. `i`: which of the points left behind it stands for, with parts in between. */
export interface Bent extends Vec3 { i: number }

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** The last points, close together and on a smooth curve. As they were left they lie metres apart, and a bend would show as corners. */
function finer(line: Vec3[]): Bent[] {
  const from = Math.max(0, line.length - 16), out: Bent[] = line.slice(0, from).map((p, i) => ({ x: p.x, y: p.y, z: p.z, i }));
  for (let i = from; i < line.length - 1; i++) {
    const b = line[i], c = line[i + 1], a = line[i - 1] ?? b, e = line[i + 2] ?? c;
    if (len(sub(c, b)) < 0.01) continue;
    for (let j = 0; j < 5; j++) {
      const t = j / 5, at = (a: number, b: number, c: number, e: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a)));
      out.push({ x: at(a.x, b.x, c.x, e.x), y: at(a.y, b.y, c.y, e.y), z: at(a.z, b.z, c.z, e.z), i: i + t });
    }
  }
  const end = line.at(-1)!;
  return [...out, { x: end.x, y: end.y, z: end.z, i: line.length - 1 }];
}

/** How much a bend has to be helped, seen from there: 1 close by, 0 far away. */
export const closeness = (root: Vec3, from: Vec3 | null) => from ? Math.min(1, Math.max(0, (BEND.far - len(sub(root, from))) / (BEND.far - BEND.near))) : 0;

/** What a wing has left behind, oldest first, up to where the wing is now (`root`), with its curve made plain. `ahead`: the way the root moves. `from`: about where you look from, null for far away. */
export function bent(line: Vec3[], root: Vec3, ahead: Vec3, from: Vec3 | null = root): Bent[] {
  const way = norm(ahead), much = BEND.much * closeness(root, from);
  return finer([...line, root]).map(p => {
    const d = sub(p, root), along = -dot(d, way);
    if (along <= 0) return { ...root, i: p.i };
    const off = sub(d, scale(way, -along)), wide = much * Math.exp(-along / BEND.reach);
    // However hard the jet rolls and pulls at once, the line never swings out further than it reaches back.
    const more = wide / (1 + wide * len(off) / along);
    return { x: p.x + off.x * more, y: p.y + off.y * more, z: p.z + off.z * more, i: p.i };
  });
}
