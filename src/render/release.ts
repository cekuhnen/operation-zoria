import * as THREE from 'three';

/** Pictures that belong to one room alone. Shared ones are not in here, so nobody else loses theirs. */
const alone = new WeakSet<THREE.Texture>(), all: WeakRef<HTMLCanvasElement>[] = [];
/** Mark a painted picture as belonging to one room, so that its memory can be given back with the room. */
export function own<T extends THREE.Texture>(t: T): T { alone.add(t); count(t.image); return t; }
/** Count this canvas in `paintedMemory`. */
export function count(c: unknown) { if (typeof HTMLCanvasElement !== 'undefined' && c instanceof HTMLCanvasElement) all.push(new WeakRef(c)); }
/** Megabytes in the painted pictures that are still held, with those on the page. */
export function paintedMemory() {
  const held = new Set<HTMLCanvasElement>(document.querySelectorAll('canvas'));
  for (let i = all.length; i--;) { const c = all[i].deref(); if (c) held.add(c); else all.splice(i, 1); }
  let sum = 0; for (const c of held) sum += c.width * c.height * 4; return Math.round(sum / 1048576);
}
/** Give back a picture. Safari frees the memory of a canvas late, unless the canvas is made small. */
export function forget(t: THREE.Texture) {
  t.dispose(); if (!alone.has(t)) return;
  const c = t.image as Partial<HTMLCanvasElement> | null; if (c && 'getContext' in c) c.width = c.height = 0;
}
/** Give back everything drawn in these scenes. What other places show too is sent to the graphics chip again when it is next needed. */
export function release(...roots: (THREE.Object3D | null | undefined)[]) {
  const things = new Set<{ dispose(): void }>(), pictures = new Set<THREE.Texture>();
  const look = (v: unknown) => { if (v instanceof THREE.Texture) pictures.add(v); };
  for (const root of roots) {
    root?.traverse(o => {
      const m = o as THREE.Mesh; if (m.geometry) things.add(m.geometry);
      for (const q of [m.material].flat()) if (q) { things.add(q); for (const v of Object.values(q)) look(v); for (const u of Object.values((q as THREE.ShaderMaterial).uniforms ?? {})) look(u?.value); }
      if (o instanceof THREE.InstancedMesh || o instanceof THREE.Light) things.add(o);
    });
    const echo = root?.userData.echo as THREE.WebGLRenderTarget | undefined; if (echo) things.add(echo);
  }
  for (const t of things) t.dispose(); for (const t of pictures) forget(t);
}
