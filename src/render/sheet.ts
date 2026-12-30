import * as THREE from 'three';
import { own } from './release';

export const FONT = '"DejaVu Sans Mono", Menlo, Consolas, monospace';
export type Pen = CanvasRenderingContext2D;
/** A flat picture, painted once: lit by the room, or shining by itself when `bright`. */
export function sheet(w: number, h: number, wide: number, bright: boolean, paint: (c: Pen, w: number, h: number) => void, rough = 0.9) {
  const canvas = document.createElement('canvas'); canvas.width = wide; canvas.height = Math.round(wide * h / w);
  const c = canvas.getContext('2d')!, map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; paint(c, canvas.width, canvas.height);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), (bright ? new THREE.MeshBasicMaterial({ map }) : new THREE.MeshStandardMaterial({ map, roughness: rough })) as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial);
  if (!bright) m.receiveShadow = true;
  return { m, c, map, w: canvas.width, h: canvas.height };
}
