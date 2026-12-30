/** A camera of this device. Some browsers change the `id` from visit to visit, so the name counts as well. */
export interface Camera { id: string; name: string }

/** The cameras in what the browser lists. Before the player allows a camera, the browser keeps their names back, and they are left out. */
export const camerasIn = (devices: readonly Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>[]): Camera[] =>
  devices.filter(d => d.kind === 'videoinput' && d.deviceId && d.label).map(d => ({ id: d.deviceId, name: d.label }));

/** The chosen camera among those connected now, or null. */
export const findCamera = (chosen: Camera | null, list: readonly Camera[]) =>
  chosen && (list.find(c => c.id === chosen.id) ?? list.find(c => c.name === chosen.name)) || null;

/** What to ask the browser for: `exact` takes that camera or none. Without a choice it is the one that looks at the player. */
export const pictureFrom = (chosen: Camera | null, exact = false): MediaTrackConstraints => ({
  ...chosen ? { deviceId: exact ? { exact: chosen.id } : { ideal: chosen.id } } : { facingMode: 'user' },
  width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 },
});

/** The choice as it is kept in the browser. Null leaves it to the browser. */
export function readCamera(text: string | null): Camera | null {
  try {
    const v = JSON.parse(text ?? 'null') as Partial<Camera> | null;
    return v && typeof v.id === 'string' && typeof v.name === 'string' && v.name ? { id: v.id, name: v.name } : null;
  } catch { return null; }
}
