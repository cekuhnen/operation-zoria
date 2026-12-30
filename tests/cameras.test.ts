import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Camera, camerasIn, findCamera, pictureFrom, readCamera } from '../src/input/cameras';
import { FaceTracker } from '../src/input/face';

const PHONE: Camera = { id: 'p', name: 'iPhone Camera' }, OBS: Camera = { id: 'o', name: 'OBS Virtual Camera' };
const device = (c: Camera, kind: MediaDeviceKind = 'videoinput') => ({ kind, deviceId: c.id, label: c.name });

describe('Cameras', () => {
  it('lists cameras only, and only those with a name', () => {
    expect(camerasIn([device(OBS), device({ id: 'm', name: 'Microphone' }, 'audioinput'), device({ id: '', name: '' }), device(PHONE)])).toEqual([OBS, PHONE]);
  });
  it('finds the chosen camera again, also under a new id', () => {
    expect(findCamera(PHONE, [OBS, PHONE])).toBe(PHONE);
    const again = { id: 'new', name: PHONE.name };
    expect(findCamera(PHONE, [OBS, again])).toBe(again);
    expect(findCamera(PHONE, [OBS])).toBeNull();
    expect(findCamera(null, [OBS])).toBeNull();
  });
  it('asks for the one facing the player without a choice', () => {
    expect(pictureFrom(null)).toMatchObject({ facingMode: 'user' });
    expect(pictureFrom(PHONE)).toMatchObject({ deviceId: { ideal: 'p' } });
    expect(pictureFrom(PHONE, true)).toMatchObject({ deviceId: { exact: 'p' } });
  });
  it('reads the kept choice, and nothing from a broken one', () => {
    expect(readCamera(JSON.stringify(PHONE))).toEqual(PHONE);
    for (const bad of [null, '', 'null', '{', '3', '{"id":4,"name":"x"}']) expect(readCamera(bad)).toBeNull();
  });
});

describe('Opening a camera', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  /** A browser that offers OBS whatever is wished for, unless it is told exactly. */
  function browser(list: Camera[]) {
    const stopped: string[] = [];
    vi.stubGlobal('navigator', { mediaDevices: {
      enumerateDevices: async () => list.map(c => device(c)),
      getUserMedia: async ({ video }: { video: { deviceId?: { exact?: string } } }) => {
        const c = list.find(x => x.id === video.deviceId?.exact) ?? OBS, track = { label: c.name, getSettings: () => ({ deviceId: c.id }), stop: () => stopped.push(c.id) };
        return { getTracks: () => [track], getVideoTracks: () => [track] };
      },
    } });
    return stopped;
  }
  type Inside = { open(chosen: Camera | null, stale: () => boolean): Promise<MediaStream> };
  const open = async (chosen: Camera | null) => { const f = new FaceTracker(() => {}); await (f as unknown as Inside).open(chosen, () => false); return f; };

  it('changes to the chosen camera when the browser opens another, and lets that one go', async () => {
    const stopped = browser([OBS, { ...PHONE, id: 'new' }]);
    expect((await open(PHONE)).camera).toEqual({ id: 'new', name: PHONE.name });
    expect(stopped).toEqual(['o']);
  });
  it('stays with the camera there is when the chosen one is not connected', async () => {
    const stopped = browser([OBS]);
    expect((await open(PHONE)).camera).toEqual(OBS);
    expect(stopped).toEqual([]);
  });
});
