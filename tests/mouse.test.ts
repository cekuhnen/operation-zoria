import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REACH, moved } from '../src/input/mouse';
import { createFlight } from '../src/sim/flight';

describe('the mouse as the stick', () => {
  it('stays where it was left and stops at the end', () => {
    const half = moved({ x: 0, y: 0 }, REACH.roll / 2, 0);
    expect(half).toEqual({ x: 0.5, y: 0 });
    // Pushed far past the end, it comes back as soon as the hand does.
    expect(moved(moved(half, 9 * REACH.roll, 0), -REACH.roll / 2, 0).x).toBeCloseTo(0.5);
  });
  it('rolls more calmly than it pulls', () => {
    const at = moved({ x: 0, y: 0 }, 100, 100);
    expect(at.x).toBeLessThan(at.y * 0.7);
  });
});

describe('mouse and keys together', () => {
  const on: Record<string, (e: unknown) => void> = {};
  beforeEach(() => {
    vi.stubGlobal('addEventListener', (name: string, f: (e: unknown) => void) => { on[name] = f; });
    vi.stubGlobal('HTMLInputElement', class {}); vi.stubGlobal('HTMLSelectElement', class {});
    return () => vi.unstubAllGlobals();
  });
  const press = (code: string) => on.keydown({ code, preventDefault() {} });

  it('fires nothing while the weapons are off, nor with a trigger that was held as they came on', async () => {
    const { Input } = await import('../src/input/input'), input = new Input(), s = createFlight('air'), step = () => { input.update(1 / 60); return [input.trigger, input.launching, input.asked]; };
    input.reset(false); expect(input.controls.safe).toBe(true); input.reset(true); expect(input.controls.safe).toBe(false);
    input.controls.safe = true; input.mouse.trigger = true; expect(step()).toEqual([false, false, true]); expect(step()).toEqual([false, false, false]);
    expect(input.weapons(s)).toBe('Weapons on'); expect(step()).toEqual([false, false, false]);
    input.mouse.trigger = false; step(); input.mouse.trigger = true; expect(step()).toEqual([true, false, false]);
    // Shift+C holds the key of the cannon: it neither fires nor complains.
    input.mouse.trigger = false; step(); press('KeyC'); expect(input.weapons(s)).toBe('Weapons off'); expect(step()).toEqual([false, false, false]);
    on.keyup({ code: 'KeyC' }); step(); press('KeyX'); expect(step()).toEqual([false, false, true]);
  });
  it('flies, fires, and lets an arrow key go first', async () => {
    const { Input } = await import('../src/input/input'), input = new Input();
    Object.assign(input.mouse, { pitch: 0.4, roll: -0.3, trigger: true });
    input.update(1 / 60);
    expect(input.controls.pitch).toBe(0.4); expect(input.controls.roll).toBe(-0.3); expect(input.trigger).toBe(true);
    press('ArrowRight');
    for (let i = 0; i < 60; i++) input.update(1 / 60);
    expect(input.controls.roll).toBe(1); expect(input.controls.pitch).toBe(0.4);
  });
  it('launches with the middle button like X, with the stick or without, but not where the wheel changes the range', async () => {
    const { Input } = await import('../src/input/input'), { MouseStick } = await import('../src/input/mouse'), input = new Input();
    vi.stubGlobal('document', { addEventListener() {}, pointerLockElement: null, exitPointerLock() {} });
    const stage: typeof on = {}, keys: string[] = [], at = { flying: true, radar: false };
    input.onKey = code => { keys.push(code); };
    const stick = new MouseStick({ addEventListener: (name: string, f: (e: unknown) => void) => { stage[name] = f; }, classList: { toggle() {} } } as unknown as HTMLElement,
      { querySelector: () => ({ style: {} }) } as unknown as HTMLElement, input, () => at.flying, () => false, () => at.radar, () => {});
    const click = (button: number) => stage.mousedown({ button, preventDefault() {} }), launching = () => { input.update(1 / 60); return input.launching; };
    click(1); expect(keys).toEqual(['KeyX']); expect(launching()).toBe(true); expect(input.trigger).toBe(false);
    // Letting go of another button changes nothing.
    on.mouseup({ button: 0 }); expect(launching()).toBe(true); on.mouseup({ button: 1 }); expect(launching()).toBe(false);
    at.radar = true; click(1); expect(keys).toHaveLength(1); expect(launching()).toBe(false);
    // With the stick the hidden pointer lies on nothing.
    click(2); expect(stick.on).toBe(true); click(1); expect(keys).toHaveLength(2); expect(launching()).toBe(true);
    stick.modeChanged(); expect(launching()).toBe(false);
    at.flying = false; click(1); expect(keys).toHaveLength(2); expect(launching()).toBe(false);
  });
  it('turns the pull round with the same setting as the keys', async () => {
    const { Input } = await import('../src/input/input'), input = new Input();
    input.invertPitch = true; input.mouse.pitch = 0.4; input.update(1 / 60);
    expect(input.controls.pitch).toBe(-0.4);
  });
});
