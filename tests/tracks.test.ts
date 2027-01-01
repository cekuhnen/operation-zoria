import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Replay, type Thread, modelFor, placeAt } from '../src/render/tracks';
import { MODELS } from '../src/render/world';
import { createFlight } from '../src/sim/flight';
import { type Kind, loadout } from '../src/sim/loadout';
import { type Path, Sortie } from '../src/sim/sortie';

const flown = (over: Partial<Thread> = {}): Thread => ({ who: 'you', color: '#fff', times: [0, 2, 4, 6], ground: [0, 0, 0, 0], points: [[0, 0, 0], [0, 1, -1], [0, 1, -2], [1, 1, -2]].map(p => new THREE.Vector3(...p)), ...over });
const length = (g: THREE.BufferGeometry) => g.drawRange.count;

describe('the flight over the table', () => {
  it('knows where the jet was, and which way it flew', () => {
    const at = new THREE.Vector3(), p = placeAt(flown(), 1, at)!;
    expect(at.toArray()).toEqual([0, 0.5, -0.5]);
    expect(p.heading).toBeCloseTo(0);
    expect(p.climb).toBeCloseTo(Math.PI / 4);
    placeAt(flown(), 5.99, at); expect(at.x).toBeCloseTo(1, 1);
  });
  it('shows nothing before something was there, and holds the last place', () => {
    const at = new THREE.Vector3(), late = flown({ times: [10, 12, 14, 16] });
    expect(placeAt(late, 9, at)).toBeNull();
    expect(placeAt(late, 99, at)!.over).toBe(true);
    expect(at.x).toBe(1);
  });
  it('draws the thread only up to the moment shown', () => {
    const r = new Replay([flown()], () => new THREE.Group()), tube = (r.group.children[0] as THREE.Mesh).geometry;
    r.show(0); expect(length(tube)).toBe(0);
    r.show(3); const half = length(tube); expect(half).toBeGreaterThan(0);
    r.show(6); expect(length(tube)).toBe(tube.index!.count); expect(half).toBeLessThan(tube.index!.count);
  });
  it('does not put a lost jet at the end of its track', () => {
    const jet = new THREE.Group(), r = new Replay([flown({ lost: true })], () => jet);
    r.show(5); expect(jet.visible).toBe(true);
    r.show(6); expect(jet.visible).toBe(false);
  });
  it('can show a flight that ended where it began', () => {
    const still = flown({ times: [0], ground: [0], points: [new THREE.Vector3()] }), same = flown({ points: [0, 0, 0, 0].map(() => new THREE.Vector3()) });
    for (const t of [still, same]) { const r = new Replay([t], () => new THREE.Group()); r.show(3); r.group.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g) expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true); }); }
  });
  it('has a model for everyone in every mission', () => {
    const who: Path['who'][] = ['you', 'wing', 'bomber', 'fighter', 'drone', 'decoy', 'jet', 'cruise', 'ship', 'sub', 'boat', 'convoy', 'vehicle', 'friend'];
    for (const kind of ['duel', 'ships', 'silent', 'column', 'radars', 'train', 'bombers', 'transport', 'defector', 'corridor', 'airfield', 'glide', 'geese', 'northwester', 'night', 'road', 'four', 'advance', 'rooks', 'owl', 'shadow'] as Kind[]) for (const w of who) expect(MODELS, `${w} in ${kind}`).toHaveProperty(modelFor(w, kind)[0]);
  });
  it('remembers how high everyone flew', () => {
    const run = new Sortie({ kind: 'duel', seed: 1, level: 'pilot' }, loadout(4)), s = createFlight('runway');
    s.pos.y = 3210;
    for (let i = 0; i < 300; i++) run.step(s, 1 / 60);
    expect(run.paths[0].points.length).toBeGreaterThan(1);
    expect(run.paths[0].points[0].y).toBe(3210);
    expect(run.paths[1].points[0].y).toBeGreaterThan(500);
  });
});
