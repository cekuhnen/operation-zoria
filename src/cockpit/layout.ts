import file from '../../cockpit-template/cockpit-layout.json';

type Pair = [number, number];
export interface Dial { id: string; center: Pair; radius: number; minAngle: number; maxAngle: number }
export interface Layout {
  hud: { center: Pair; radius: number };
  display: { path: string };
  dials: Dial[];
  /** Two small screens beside the main one: x, y, width, height. */
  sides?: { engine: [number, number, number, number]; horizon: [number, number, number, number] };
  /** Two mirrors on the canopy frame, left and right: x, y, width, height. The painting is open there. */
  mirrors?: [number, number, number, number][];
  /** The names below the four covered buttons, which light up: x, y, width, height. */
  names?: Record<'power' | 'engine' | 'fire' | 'weapons', [number, number, number, number]>;
  warningLamps: { x: number; y: number; w: number; h: number; gap: number; count: number; positions?: Pair[] };
  /** True when the painting already includes these, so the game stops drawing them. */
  painted?: { dialMarks: boolean; lampNames: boolean };
}
export const layout = file as unknown as Layout;
export const LAMPS = ['STALL', 'TERRAIN', 'GEAR', 'FIRE'];

/** Display outline as six points: top left, top curve, top right, bottom right, bottom curve, bottom left. */
export function displayPoints(path: string): Pair[] {
  const n = (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  if (n.length !== 12) throw new Error('The display path needs exactly six points');
  return [0, 2, 4, 6, 8, 10].map(i => [n[i], n[i + 1]]);
}
export const displayPath = (p: Pair[]) => {
  const [a, b, c, d, e, f] = p.map(q => q.map(v => Math.round(v)).join(','));
  return `M${a} Q${b} ${c} L${d} Q${e} ${f} Z`;
};
export function displayBox(path: string) {
  const p = displayPoints(path), xs = [p[0], p[2], p[3], p[5]].map(q => q[0]);
  const x = Math.min(...xs), top = (p[0][1] + p[2][1]) / 2, bottom = (p[3][1] + p[5][1]) / 2;
  return { x, w: Math.max(...xs) - x, top, bottom };
}
export const lampPositions = (l: Layout['warningLamps']): Pair[] =>
  l.positions ?? Array.from({ length: l.count }, (_, i) => [l.x + i * (l.w + l.gap), l.y]);

/** Is this point of the stage on one of the mirrors, frame included? Both cockpits have them in the same place. */
export const onMirror = (x: number, y: number) => (layout.mirrors ?? []).some(([mx, my, w, h]) => x > mx - 16 && x < mx + w + 16 && y > my - 16 && y < my + h + 16);
