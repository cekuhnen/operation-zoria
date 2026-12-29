import { readFileSync } from 'node:fs';
import { REGIONS, type Region, setRegion } from '../src/sim/terrain';

/** Load a region the way the game does, but from disk. */
export function useRegion(id: Region['id']) {
  const b = readFileSync(`public/${REGIONS[id].file}`);
  setRegion(REGIONS[id], b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}
