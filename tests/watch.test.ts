import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Watch, blank } from '../src/cockpit/watch';
import { forget, own, release } from '../src/render/release';

const picture = (of: (i: number) => number[]) => Array.from({ length: 288 }, (_, i) => of(i)).flat();
describe('an empty display', () => {
  it('is see-through or one plain colour', () => {
    expect(blank(picture(() => [0, 0, 0, 0]))).toBe(true);
    expect(blank(picture(() => [7, 9, 10, 255]))).toBe(true);
    // Only a part of it is missing.
    expect(blank(picture(i => i < 40 ? [0, 0, 0, 0] : [i % 200, 90, 80, 255]))).toBe(true);
  });
  it('is not a map at night, or open sea with a few marks', () => {
    expect(blank(picture(i => i % 9 ? [18, 38, 56, 255] : [30, 48, 50, 255]))).toBe(false);
    expect(blank(picture(i => i === 100 ? [217, 245, 232, 255] : [38, 78, 110, 255]))).toBe(false);
  });
  it('is looked for every two seconds, and less often while repairs do not help', () => {
    const w = new Watch(), until = () => { let t = 0; while (!w.due(0.1)) t += 0.1; return Math.round(t + 0.1); };
    expect(until()).toBe(2); w.saw(null); expect(until()).toBe(2);
    const waits = Array.from({ length: 6 }, () => { w.saw('display'); return until(); });
    expect(waits).toEqual([2, 4, 8, 16, 30, 30]);
    w.saw(null); expect(until()).toBe(30); w.saw(null); expect(until()).toBe(2);
    expect(w.found).toEqual({ map: 0, display: 6, screen: 0 });
  });
});

describe('leaving a room', () => {
  const canvas = () => ({ width: 64, height: 32, getContext: () => null }) as unknown as HTMLCanvasElement;
  it('gives back its own pictures, but leaves those that other rooms show', () => {
    const mine = own(new THREE.Texture(canvas())), shared = new THREE.Texture(canvas()), gone: string[] = [];
    mine.addEventListener('dispose', () => gone.push('mine')); shared.addEventListener('dispose', () => gone.push('shared'));
    const g = new THREE.PlaneGeometry(), scene = new THREE.Scene(); g.addEventListener('dispose', () => gone.push('shape'));
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: mine })), new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { shade: { value: shared } } })));
    release(scene, null);
    expect(gone.sort()).toEqual(['mine', 'shape', 'shared']);
    expect([mine.image.width, mine.image.height, shared.image.width]).toEqual([0, 0, 64]);
  });
  it('does not mind a picture without a canvas', () => expect(() => forget(own(new THREE.Texture()))).not.toThrow());
});
