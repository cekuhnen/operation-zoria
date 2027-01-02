import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Gripen, lid } from '../src/render/gripen';
import { v3 } from '../src/sim/math';
import { displayBox, layout } from '../src/cockpit/layout';
import { ARC, BASE, CORNER, DESK, DIAL, EYE, FACE, HOOD, HOOP, KEYS, LINER, LINES, MIRROR_EDGE, NOSE, NUMBERS, PLATE, SCREEN, SIGHT, SILL, TAIL, WALL, arched, bowZ, onBow, mirrorZ, wallAt, onPanel, onLeaned, onSight, sightGlass, toScreen, toStage } from '../src/cockpit/seat';

const box = displayBox(layout.display.path);
/** The head at rest, pressed down by the hardest turn, and lifted by negative G. */
const HEADS = [v3(0, 0, 0), v3(0, -0.0088, 0), v3(0, 0.008, 0)];

describe('the 3D cockpit from the pilot\'s seat', () => {
  it('shows the whole main display between the shield and the edge of the picture', () => {
    for (const head of HEADS) {
      const lip = toStage(v3(0, HOOD.top - HOOD.face, HOOD.lip), head)[1];
      expect(toStage(onPanel(0, SCREEN.down - SCREEN.h / 2), head)[1]).toBeGreaterThan(lip);
      expect(toStage(onPanel(0, SCREEN.down + SCREEN.h / 2), head)[1]).toBeLessThan(1080);
    }
  });
  it('keeps the display large enough to read', () => {
    const [a, b] = [-0.5, 0.5].map(k => toStage(onPanel(k * SCREEN.w, SCREEN.down))[0]);
    expect((b - a) / box.w).toBeGreaterThan(0.9);
  });
  it('keeps the small screens in a 4:3 window', () => {
    expect(toStage(onPanel(CORNER.x + 0.045, CORNER.down, 0.022))[0]).toBeLessThan(1680);
    // Leaning forward, the whole screen is in the picture even while the head bobs, and its lower row of keys while it is still
    for (const head of HEADS) expect(toStage(onPanel(CORNER.x, CORNER.down + 0.0575, 0.022), head)[1]).toBeLessThan(1080);
    expect(toStage(onPanel(CORNER.x, CORNER.down + 0.0575 + 0.0095, 0.022))[1]).toBeLessThan(1080);
  });
  it('has a shield that sweeps down and back until it meets the walls', () => {
    const { edge, mid, nose } = HOOD, end = edge.at(-1)!;
    for (let i = 1; i < edge.length; i++) { expect(edge[i][1]).toBeLessThanOrEqual(edge[i - 1][1]); expect(edge[i][2]).toBeGreaterThanOrEqual(edge[i - 1][2]); }
    expect(end[0]).toBeGreaterThanOrEqual(WALL); expect(end[2]).toBeGreaterThan(HOOD.lip + 0.05);
    // Ahead of the panel everything gets narrower and lower: nothing stands square to the pilot, and no gap opens along the wall.
    const wall = (z: number) => { const i = z < NOSE[1][2] ? 1 : 0, [a, b] = [NOSE[i], NOSE[i + 1]]; return a[0] + (b[0] - a[0]) * (z - a[2]) / (b[2] - a[2]); };
    for (const line of [mid, nose]) { const [x, , z] = line.at(-1)!; expect(x).toBeGreaterThan(wall(z)); expect(x).toBeLessThan(wall(z) + 0.06); }
    for (let i = 1; i < edge.length; i++) { expect(nose[i][0]).toBeLessThan(mid[i][0]); expect(nose[i][1]).toBeLessThan(mid[i][1]); }
  });
  it('keeps the shield off the small screens, which stand nearer than the panel', () => {
    expect(CORNER.near).toBeLessThan(0.9);
    const line = HOOD.edge.map(([x, y, z]) => toStage(v3(x, y - HOOD.face, z)));
    // The outer corners of the pedestal, as cut to fit under the shield
    for (const [right, up] of [[FACE.flat, FACE.top], [FACE.x, FACE.low]]) {
      const p = onPanel(CORNER.x + right, CORNER.down - up, 0.022), [x, y] = toStage(v3(p.x * CORNER.near, p.y * CORNER.near, p.z * CORNER.near)), i = line.findIndex(q => q[0] > x), [a, b] = [line[i - 1], line[i]];
      expect(y).toBeGreaterThan(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
    }
  });
  it('closes in behind the seat until it meets the spine', () => {
    for (let i = 1; i < TAIL.length; i++) expect(TAIL[i][0]).toBeLessThan(TAIL[i - 1][0]);
    expect(wallAt(-0.3)).toBeCloseTo(WALL); expect(wallAt(TAIL[0][2])).toBeCloseTo(WALL);
    expect(Math.abs(wallAt(HOOP.z) - HOOP.w)).toBeLessThan(0.01);
  });
  it('fits inside the jet, as seen from outside', () => {
    const jet = new Gripen(); jet.group.updateMatrixWorld(true);
    /** What a ray hits first, from outside the jet towards this point, measured from the pilot's eye. */
    const hit = (from: THREE.Vector3, to: THREE.Vector3) => new THREE.Raycaster(from, to.clone().sub(from).normalize()).intersectObject(jet.group, true)[0]?.point.sub(new THREE.Vector3(EYE.x, EYE.y, EYE.z));
    const at = (x: number, y: number, z: number) => new THREE.Vector3(EYE.x + x, EYE.y + y, EYE.z + z);
    // The eye is under the canopy, with room for a helmet
    const roof = hit(at(0, 3, 0), at(0, 0, 0))!; expect(roof.y).toBeGreaterThan(0.2); expect(roof.y).toBeLessThan(0.4);
    // The skin of the jet covers the walls all the way along and from just under the rail down to the floor: only the frame of the canopy shows
    for (const z of [-0.95, -0.75, -0.55, -0.3, 0, 0.3, 0.6, 0.9, 1.2]) for (const y of [-0.35, -0.5, -0.7, -0.9]) {
      const low = z < -0.6 ? y - 0.08 : y;
      expect(hit(at(3, low, z), at(0, low, z))!.x, `at ${z}, ${low}`).toBeGreaterThan(wallAt(z) + 0.03);
    }
    // The spine starts as wide and as high as the hoop that ends the canopy
    const top = hit(at(0, 3, HOOP.z + 0.12), at(0, 0, HOOP.z + 0.12))!, side = hit(at(3, -0.13, HOOP.z + 0.12), at(0, -0.13, HOOP.z + 0.12))!;
    expect(Math.abs(top.y - HOOP.top)).toBeLessThan(0.03); expect(Math.abs(side.x - HOOP.w)).toBeLessThan(0.03);
  });
  it('lets the canopy rail rest on the skin of the jet, from the nose to the spine', () => {
    const jet = new Gripen(); jet.update(0, false, 0); jet.group.updateMatrixWorld(true);
    const down = new THREE.Raycaster(), rail = [...NOSE].reverse().concat(TAIL);
    for (const z of [-1.2, -1, -0.8, -0.6, -0.4, -0.1, 0.2, 0.5, 0.8, 1.1]) {
      const i = rail.findIndex(p => p[2] >= z), [a, b] = [rail[i - 1], rail[i]], k = (z - a[2]) / (b[2] - a[2]), y = a[1] + (b[1] - a[1]) * k;
      // From just above the rail, so that the glass is left out
      down.set(new THREE.Vector3(a[0] + (b[0] - a[0]) * k + 0.045 + EYE.x, y + 0.03 + EYE.y, z + EYE.z), new THREE.Vector3(0, -1, 0));
      expect(y - (down.intersectObject(jet.group, true)[0].point.y - EYE.y), `at ${z}`).toBeLessThan(0.1);
    }
  });
  it('joins the shield and the sides in one line, with the side instruments low beside the seat', () => {
    expect(LINER[0]).toEqual(HOOD.edge[3]); expect(LINER[1]).toEqual(HOOD.edge[4]);
    for (let i = 1; i < LINER.length; i++) { expect(LINER[i][1]).toBeLessThanOrEqual(LINER[i - 1][1]); expect(LINER[i][2]).toBeGreaterThan(LINER[i - 1][2]); }
    for (const [x, y, z] of LINER.slice(1)) { expect(y).toBeLessThan(SILL - 0.05); expect(x).toBeLessThan(wallAt(z)); expect(DESK.y).toBeLessThan(y - 0.15); }
    expect(DESK.x + DESK.w / 2).toBeLessThan(LINER.at(-1)![0]);
  });
  it('leaves the lowest line of the head-up display free of the box it stands on', () => {
    for (const head of HEADS) expect(toStage(v3(0, BASE.top, BASE.front), head)[1]).toBeGreaterThan(layout.hud.center[1] + 235 + 7);
  });
  it('keeps every mark of the head-up display on its glass', () => {
    const [cx, cy] = layout.hud.center, side = 35 * Math.PI / 180, x = (ARC + 13) * Math.cos(side), y = (ARC + 13) * Math.sin(side);
    // The arcs, the large numbers, the lowest line, and the top of the heading numbers
    const marks = [[ARC + 13, 0], [x, -y], [x, y], [NUMBERS, -84], [LINES, 247], [30, DIAL.down - DIAL.r - DIAL.label - 12]];
    for (const head of HEADS) {
      const [, [tx, ty], [bx, by]] = sightGlass(head);
      for (const [ux, uy] of marks) {
        const { x: mx, y: my } = onSight(ux, uy);
        const at = (cy + my - ty) / (by - ty);
        expect(at).toBeGreaterThan(0); expect(at).toBeLessThan(1);
        expect(cx + mx).toBeLessThan(tx + (bx - tx) * at);
      }
    }
  });
  it('keeps the rim of the second glass clear of the heading numbers, and below that of the first', () => {
    const top = (glass: typeof PLATE.second | [typeof SIGHT.tip, typeof SIGHT.foot], head: typeof HEADS[0]) => toStage(arched(glass[0], glass[1])[12], head)[1];
    for (const head of HEADS) {
      const number = layout.hud.center[1] + onSight(0, DIAL.down - DIAL.r - DIAL.label - 12).y;
      expect(top(PLATE.second, head)).toBeLessThan(number - 4); expect(top(PLATE.second, head)).toBeGreaterThan(top([SIGHT.tip, SIGHT.foot], head) + 20);
    }
  });
  it('lays the scales and numbers in the plane of the leaning glass', () => {
    const [, [tx, ty], [bx, by]] = sightGlass(), post = (tx - bx) / (by - ty), [cx] = layout.hud.center;
    // An upright line at the edge of the glass runs along the post; in the middle nothing moves.
    const edge = (bx + (tx - bx) * (by - layout.hud.center[1]) / (by - ty)) - cx, up = onSight(edge, -150), low = onSight(edge, 200);
    expect((up.x - low.x) / (low.y - up.y)).toBeCloseTo(post, 6); expect(up.size).toBeGreaterThan(1); expect(low.size).toBeLessThan(1);
    expect(onSight(0, 0)).toMatchObject({ x: 0, y: 0, size: 1 }); expect(onSight(0, 150).x).toBeCloseTo(0);
  });
  it('keeps the key block between the head-up display and the main display', () => {
    for (const head of HEADS) {
      expect(toStage(v3(0, KEYS.y + KEYS.h / 2, KEYS.z), head)[1]).toBeGreaterThan(layout.hud.center[1] + 235 + 7);
      expect(toStage(v3(0, KEYS.y - KEYS.h / 2, KEYS.z), head)[1]).toBeLessThan(toStage(onPanel(0, SCREEN.down - SCREEN.h / 2), head)[1]);
    }
  });
  it('has the mirrors in the same place as the painted cockpit', () => {
    const p = MIRROR_EDGE.map(([x, y]) => toStage(v3(x, y, mirrorZ(x, y)))), xs = p.map(q => q[0]), ys = p.map(q => Math.max(0, q[1]));
    const [left, right] = layout.mirrors!, want = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    [right[0], right[1], right[0] + right[2], right[1] + right[3]].forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThan(3));
    expect(left).toEqual([1920 - right[0] - right[2], right[1], right[2], right[3]]);
  });
  it('leans the bow towards the nose at the top, the same inside and on the jet', () => {
    for (const across of [0, 1]) { const foot = onBow(0, across), top = onBow(Math.PI / 2, across); expect(Math.atan2(foot.z - top.z, top.y - foot.y) * 180 / Math.PI).toBeCloseTo(15, 1); }
    // Both bows stand on the rail, and the mirrors lie in the plane of the bow.
    for (const across of [0, 1]) { const foot = onBow(0, across); expect(Math.abs(foot.x - wallAt(foot.z))).toBeLessThan(0.03); }
    for (const t of [0.4, 0.7, 1]) for (const a of [0.2, 0.5, 0.8]) { const p = onBow(t, a); expect(mirrorZ(p.x, p.y)).toBeCloseTo(p.z, 4); }
    // The windscreen of the jet outside ends between the bows, at every height.
    const { frames, panes } = lid(), v = new THREE.Vector3(), at = (o: THREE.Object3D) => { const out: THREE.Vector3[] = []; o.updateMatrixWorld(true); o.traverse(m => { const g = (m as THREE.Mesh).geometry?.attributes.position; if (g) for (let i = 0; i < g.count; i++) out.push(v.fromBufferAttribute(g, i).applyMatrix4(m.matrixWorld).clone()); }); return out; };
    const screen = at(panes.children[0]).filter(p => p.y > 0.45), shut = at(panes.children[1]).filter(p => p.y > 0.45), past = (p: THREE.Vector3) => p.z - EYE.z - bowZ(p.y - EYE.y);
    expect(Math.max(...screen.map(past))).toBeCloseTo(0, 3); expect(Math.min(...shut.map(past))).toBeCloseTo(0, 3);
    expect(at(frames).length).toBeGreaterThan(0);
  });
  it('finds the point of the display under the pointer', () => {
    for (const head of HEADS) for (const [i, j] of [[0, 0], [-0.5, -0.5], [0.3, 0.4]]) {
      const [x, y] = toStage(onPanel(i * SCREEN.w, SCREEN.down + j * SCREEN.h), head), p = toScreen(x, y, head)!;
      expect(p.x).toBeCloseTo(box.x + (i + 0.5) * box.w, 6);
      expect(p.y).toBeCloseTo(box.top + (j + 0.5) * (box.bottom - box.top), 6);
    }
  });
});

it('keeps the writing on the glass of the head-up display when the pilot leans', () => {
  const rest = sightGlass();
  for (const head of [v3(0, 0, 0), v3(0.18, 0, 0), v3(-0.1, 0.05, -0.12)]) sightGlass(head).forEach(([x, y], i) => { const at = onLeaned(...rest[i], head); expect(at[0]).toBeCloseTo(x, 6); expect(at[1]).toBeCloseTo(y, 6); });
});
