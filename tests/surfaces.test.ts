import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Gripen } from '../src/render/gripen';
import { Su35 } from '../src/render/su35';
import { NEUTRAL, stickFrom, su35Surfaces, surfacesFor } from '../src/render/surfaces';
import { fromHeadingPitch, qmul, v3 } from '../src/sim/math';

const flying = { vel: v3(0, 0, -180), alpha: 0, flaps: 0, onGround: false }, still = { pitch: 0, roll: 0, yaw: 0, brake: false };
/** Average position of the edge furthest back (or front) of each part, after the surfaces settle. */
function edges(c: Partial<typeof still>, s: Partial<typeof flying> = {}) {
  const jet = new Gripen(), want = surfacesFor({ ...still, ...c }, { ...flying, ...s });
  for (let i = 0; i < 200; i++) jet.steer(want, 1 / 60);
  jet.group.updateMatrixWorld(true);
  const rest = new Gripen(); rest.group.updateMatrixWorld(true);
  const at = (j: Gripen, name: 'canard' | 'inner' | 'outer' | 'slatIn' | 'brake', i: 0 | 1, front: boolean) => edge(j.parts[name][i].mesh, front);
  const edge = (m: THREE.Mesh, front: boolean) => {
    const g = m.geometry.getAttribute('position'), v = Array.from({ length: g.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(g, k));
    const z = front ? Math.min(...v.map(p => p.z)) : Math.max(...v.map(p => p.z));
    return v.find(p => p.z === z)!.clone().applyMatrix4(m.matrixWorld);
  };
  const moved = (name: Parameters<typeof at>[1], i: 0 | 1, front = false) => at(jet, name, i, front).sub(at(rest, name, i, front));
  return { moved, rudder: edge(jet.parts.rudder.mesh, false).sub(edge(rest.parts.rudder.mesh, false)) };
}

it('is at rest with the stick centred', () => { expect(surfacesFor(still, flying)).toEqual(NEUTRAL); });
it('pulls up with canard noses up and both wing flaps up', () => {
  const e = edges({ pitch: 1 });
  for (const i of [0, 1] as const) { expect(e.moved('canard', i, true).y).toBeGreaterThan(0.15); expect(e.moved('inner', i).y).toBeGreaterThan(0.15); expect(e.moved('outer', i).y).toBeGreaterThan(0.15); }
  expect(edges({ pitch: -1 }).moved('inner', 1).y).toBeLessThan(-0.15);
});
it('rolls right with the right flaps up and the left flaps down', () => {
  const e = edges({ roll: 1 });
  expect(e.moved('inner', 1).y).toBeGreaterThan(0.15); expect(e.moved('inner', 0).y).toBeLessThan(-0.15);
  expect(e.moved('outer', 1).y).toBeGreaterThan(0.15); expect(e.moved('outer', 0).y).toBeLessThan(-0.15);
});
it('yaws right with the rudder to the right', () => { expect(edges({ yaw: 1 }).rudder.x).toBeGreaterThan(0.15); expect(edges({ yaw: -1 }).rudder.x).toBeLessThan(-0.15); });
it('opens both air brakes outwards', () => { const e = edges({ brake: true }); expect(e.moved('brake', 0).x).toBeLessThan(-0.4); expect(e.moved('brake', 1).x).toBeGreaterThan(0.4); });
it('lowers the landing flaps, and tips the canards to brake after landing', () => {
  const e = edges({}, { flaps: 1 });
  for (const i of [0, 1] as const) { expect(e.moved('inner', i).y).toBeLessThan(-0.1); expect(e.moved('slatIn', i, true).y).toBeLessThan(-0.03); }
  expect(edges({ brake: true }, { onGround: true }).moved('canard', 1, true).y).toBeLessThan(-0.4);
});

describe('Su-35', () => {
  const STILL = { pitch: 0, roll: 0, yaw: 0, brake: false };
  const back = (jet: Su35, part: keyof Su35['parts'], i: 0 | 1) => {
    jet.group.updateMatrixWorld(true);
    const m = jet.parts[part][i].mesh, g = m.geometry.getAttribute('position');
    return Array.from({ length: g.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(g, k)).sort((a, b) => b.z - a.z)[0].applyMatrix4(m.matrixWorld);
  };
  const moved = (c: Partial<typeof STILL>, part: keyof Su35['parts'], i: 0 | 1) => {
    const jet = new Su35();
    for (let n = 0; n < 200; n++) jet.steer(su35Surfaces({ ...STILL, ...c }), false, 0, 1 / 60);
    return back(jet, part, i).sub(back(new Su35(), part, i));
  };
  it('pulls up with both tailplanes trailing edge up', () => { for (const i of [0, 1] as const) expect(moved({ pitch: 1 }, 'tail', i).y).toBeGreaterThan(0.15); });
  it('rolls right with the right flaperon up and the left one down', () => { expect(moved({ roll: 1 }, 'flap', 1).y).toBeGreaterThan(0.15); expect(moved({ roll: 1 }, 'flap', 0).y).toBeLessThan(-0.15); });
  it('turns both rudders the same way to yaw, and apart to brake', () => {
    for (const i of [0, 1] as const) expect(moved({ yaw: 1 }, 'rudder', i).x).toBeGreaterThan(0.1);
    expect(moved({ brake: true }, 'rudder', 0).x).toBeLessThan(-0.1); expect(moved({ brake: true }, 'rudder', 1).x).toBeGreaterThan(0.1);
  });
  it('reads the stick from how the aircraft turns', () => {
    const a = fromHeadingPitch(1, 0.2), turn = (x: number, y: number, z: number) => qmul(a, { x, y, z, w: 1 });
    expect(stickFrom(a, turn(0.002, 0, 0), 1 / 60).pitch).toBeGreaterThan(0.5);
    expect(stickFrom(a, turn(0, 0, -0.01), 1 / 60).roll).toBeGreaterThan(0.5);
    expect(stickFrom(a, turn(0, -0.001, 0), 1 / 60).yaw).toBeGreaterThan(0.5);
  });
});
