import { describe, expect, it } from 'vitest';
import { pieceFor } from '../src/render/table';
import { MODELS } from '../src/render/world';
import { across } from '../src/screens/map';

describe('terrain table', () => {
  it('shows aircraft you know about as models, and unknown ones as plain arrows', () => {
    for (const [name, kind] of [['TU-95', 'tu95'], ['SU-34s', 'su34'], ['SU-57', 'su57'], ['SU-25S', 'redsu25'], ['MiG-29s', 'mig29'], ['F-35s', 'f35'], ['F-16s', 'f16'], ['TRANSPORT', 'tp84'], ['FIGHTERS', 'su35']]) expect(pieceFor(name, true)?.[1]).toBe(kind);
    for (const name of ['UNKNOWN', 'FROM THE EAST', 'FROM THE NORTH']) expect(pieceFor(name, true)).toBeNull();
    // A place on the ground never gets an aircraft on a stand by accident.
    expect(pieceFor('SEARCH AREA', false)).toBeNull(); expect(MODELS[pieceFor('HOME', false)![1]]).toBeTypeOf('function');
  });
  it('knows on which side of a winding border a place lies', () => {
    // The border comes from the north, turns east, and ends there: home lies south-west of it.
    const line = [[10, -200, 10, -50, 200, -50]];
    expect(across({ x: -60, z: -100 }, line)).toBe(false); expect(across({ x: 80, z: -20 }, line)).toBe(false);
    expect(across({ x: 80, z: -120 }, line)).toBe(true); expect(across({ x: 20, z: -190 }, line)).toBe(true);
    // Over a bulge and out again is home ground.
    expect(across({ x: 0, z: -100 }, [[-50, -20, 50, -20, 50, -60, -50, -60]])).toBe(false);
  });
});
