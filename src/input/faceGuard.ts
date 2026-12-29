/**
 * The face finder would report how it is used to its maker. Nothing about the player leaves the device,
 * so in this worker only files of the game itself can be fetched. This must be imported before the face finder.
 */
export const ours = (url: string, home: string) => { try { return new URL(url, home).origin === new URL(home).origin; } catch { return false; } };

const real = globalThis.fetch;
globalThis.fetch = (what, how) => ours(what instanceof Request ? what.url : String(what), globalThis.location?.href ?? '')
  ? real(what, how) : Promise.reject(new TypeError('Only files of the game can be fetched here'));
