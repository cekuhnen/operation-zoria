import type { Region } from './terrain';
/** What hangs under the jet. Every store costs time on the ground, and weight and drag in the air: see burden.ts. */
export type Kind = 'intercept' | 'escorts' | 'raid' | 'duel' | 'strike' | 'ships' | 'sub' | 'low' | 'boats' | 'column' | 'silent' | 'radars' | 'bombers' | 'transport' | 'defector' | 'bear' | 'corridor' | 'depot' | 'train' | 'command' | 'airfield' | 'glide' | 'advance' | 'geese' | 'northwester' | 'night' | 'road' | 'four' | 'bridge' | 'rescue' | 'hornets' | 'rooks' | 'owl' | 'ghost' | 'shadow';
export const KINDS: Kind[] = ['intercept', 'escorts', 'raid', 'duel', 'strike', 'ships', 'sub', 'low', 'boats', 'column', 'silent', 'radars', 'bombers', 'transport', 'defector', 'bear', 'corridor', 'depot', 'train', 'command', 'airfield', 'glide', 'advance', 'geese', 'northwester', 'night', 'road', 'four', 'bridge', 'rescue', 'hornets', 'rooks', 'owl', 'ghost', 'shadow'];
/** Where each mission is flown unless a task names another place. */
export const HOME: Record<Kind, Region['id']> = { intercept: 'lofoten', escorts: 'lofoten', shadow: 'lofoten', raid: 'carpathians', duel: 'carpathians', strike: 'carpathians', ships: 'gotland', sub: 'gotland', low: 'carpathians', boats: 'odesa', column: 'gotland', silent: 'baltic', radars: 'carpathians', bombers: 'odesa', transport: 'gotland', defector: 'lapland', bear: 'lofoten', corridor: 'lofoten', depot: 'border', train: 'border', command: 'border', airfield: 'border', glide: 'border', advance: 'border', geese: 'lofoten', northwester: 'lofoten', night: 'lapland', road: 'lapland', four: 'lofoten', bridge: 'border', rescue: 'border', hornets: 'border', rooks: 'border', owl: 'gotland', ghost: 'border' };
/** Missions flown with weapons. */
export const isArmed = (kind: Kind) => kind !== 'intercept' && kind !== 'escorts' && kind !== 'sub' && kind !== 'silent';

export type Store = 'ir' | 'rdr' | 'ag' | 'arm' | 'gbu' | 'sdb' | 'mk' | 'asm' | 'ffar';
/**
 * Generic names for the kinds of weapon a Gripen carries. `each` is how many hang on one station, `time` the
 * seconds to load a station. The radar hunter is planned for the real Gripen E and not yet in service.
 */
export const STORES: Record<Store, { name: string; many: string; short: string; use: string; each: number; time: number }> = {
  ir: { name: 'Heat-seeking missile', many: 'heat-seeking missiles', short: 'IR', use: 'Aircraft and drones, up to 8 km. One that runs away gets clear from about 4 km', each: 1, time: 15 },
  rdr: { name: 'Radar missile', many: 'radar missiles', short: 'RDR', use: 'Aircraft up to 30 km, drones up to 12 km. Fighters can outrun it from about 14 km. Keep the target on your radar', each: 1, time: 15 },
  ag: { name: 'Ground missile', many: 'ground missiles', short: 'AG', use: 'Vehicles and ships, up to 6 km, from any height', each: 1, time: 15 },
  arm: { name: 'Radar hunter', many: 'radar hunters', short: 'ARM', use: 'Air defence radars, up to 16 km. The radar switches off while it flies: sure within 6 km, further away it may miss', each: 1, time: 20 },
  gbu: { name: 'Guided bomb', many: 'guided bombs', short: 'GBU', use: 'Hits hard and precisely. Reaches further the higher you fly', each: 1, time: 20 },
  sdb: { name: 'Glide bombs, rack of 4', many: 'glide bombs', short: 'SDB', use: 'Small, glides about 6 km for each 1,000 m of height. Air defences can shoot it down', each: 4, time: 25 },
  mk: { name: 'Plain bombs, pair', many: 'plain bombs', short: 'MK', use: 'No guidance: fly the cross over the target and drop, or hold the launch key low down and pull up to throw it up to 4 km', each: 2, time: 15 },
  ffar: { name: 'Rockets, pod of 19', many: 'rockets', short: 'FFAR', use: 'No guidance: dive, put the cross on the target and hold to fire a stream. Best from 1 to 2 km. Weak against tanks and large ships', each: 19, time: 20 },
  asm: { name: 'Anti-ship missile', many: 'anti-ship missiles', short: 'ASM', use: 'Ships, 3 to 25 km, skims the waves. A warship can shoot it down', each: 1, time: 25 },
};
type Spot = 'belly' | 'wing' | 'tip';
/** Stations in the order they are used: under the body, inner pair, outer pair, wingtips. The place is where the pylon ends and the store begins: its foot, or at the wingtip the outer side of the rail. */
export const RAILS: readonly { name: string; x: number; y: number; z: number; at: Spot }[] = [
  { name: 'Under the body, left', x: -0.42, y: -1.36, z: 1.2, at: 'belly' }, { name: 'Under the body, right', x: 0.42, y: -1.36, z: 1.2, at: 'belly' },
  { name: 'Left inner wing', x: -1.95, y: -0.6, z: 1.9, at: 'wing' }, { name: 'Right inner wing', x: 1.95, y: -0.6, z: 1.9, at: 'wing' },
  { name: 'Left outer wing', x: -3.05, y: -0.6, z: 3, at: 'wing' }, { name: 'Right outer wing', x: 3.05, y: -0.6, z: 3, at: 'wing' },
  { name: 'Left wingtip', x: -4.3, y: -0.22, z: 2.9, at: 'tip' }, { name: 'Right wingtip', x: 4.3, y: -0.22, z: 2.9, at: 'tip' },
];
/** From the middle of each store to the top of its lugs, or of its rack. */
export const TOP: Record<Store, number> = { ir: 0.118, rdr: 0.13, ag: 0.19, arm: 0.17, gbu: 0.18, sdb: 0.14, mk: 0.14, ffar: 0.24, asm: 0.28 };
/** Where the middle of a store is when it hangs on a station, touching it, and how far it is rolled. At the wingtips it hangs on the side of the rail; under the wings a heat seeker sits further forward, so that all its lugs are on the shoe. */
export function seat(rail: number, w: Store) {
  const { x, y, z, at } = RAILS[rail], side = Math.sign(x);
  return at === 'tip' ? { x: x + side * TOP[w], y, z, roll: side * Math.PI / 2 } : { x, y: y - TOP[w], z: w === 'ir' ? z - 0.3 : z, roll: 0 };
}
const CARRY: Record<Spot, Store[]> = { tip: ['ir'], wing: ['ir', 'rdr', 'ag', 'arm', 'gbu', 'sdb', 'mk', 'asm', 'ffar'], belly: ['rdr', 'gbu', 'sdb', 'mk'] };
/** What makes sense for each mission. */
const USEFUL: Partial<Record<Kind, Store[]>> = { raid: ['ir', 'rdr'], low: ['ir', 'rdr'], duel: ['ir', 'rdr'], hornets: ['ir', 'rdr'], rooks: ['ir', 'rdr'], bombers: ['ir', 'rdr'], defector: ['ir', 'rdr'], owl: ['ir', 'rdr'], shadow: ['ir', 'rdr'], bear: ['ir', 'rdr'], transport: ['ir', 'rdr'], strike: ['ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar'], ships: ['asm', 'ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar'], boats: ['ag', 'ffar'], column: ['ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar'], radars: ['ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar'], corridor: ['gbu', 'sdb', 'mk', 'ag', 'arm', 'ffar'], depot: ['mk', 'gbu', 'sdb', 'ag', 'arm'], train: ['ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar', 'ir'], ghost: ['ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar', 'ir'], command: ['mk', 'ffar', 'ag', 'gbu', 'sdb', 'arm'], airfield: ['gbu', 'sdb', 'mk', 'ag', 'ffar', 'arm', 'ir'], glide: ['ir', 'rdr'], geese: ['ir', 'rdr'], northwester: ['ir', 'rdr'], night: ['ir', 'rdr'], road: ['ir', 'rdr'], four: ['gbu', 'sdb', 'mk', 'ag', 'arm', 'ffar'], advance: ['ag', 'gbu', 'sdb', 'mk', 'arm', 'ir', 'rdr', 'ffar'], bridge: ['gbu', 'mk', 'arm'], rescue: ['ag', 'arm', 'gbu', 'sdb', 'mk', 'ffar', 'ir', 'rdr'] };
export const choices = (kind: Kind, rail: number): Store[] => (USEFUL[kind] ?? []).filter(w => CARRY[RAILS[rail].at].includes(w));

export type Rails = (Store | null)[];
export interface Loadout { rails: Rails; pod: boolean; /** Tanks filled to the top. */ full?: boolean }

export const LOAD_TIME = { missile: 15, pod: 30, cannon: 15, fuel: 45 };
/** A number of stations with the same store, wingtips first where they can carry it. */
export function loadout(stations: number, pod = false, store: Store = 'ir'): Loadout {
  let n = stations;
  const rails: Rails = RAILS.map(() => null);
  for (let i = RAILS.length - 1; i >= 0 && n > 0; i--) if (CARRY[RAILS[i].at].includes(store)) { rails[i] = store; n--; }
  return { rails, pod };
}
const fit = (belly: Store | null, inner: Store | null, outer: Store | null, tip: Store | null = null): Rails => [belly, belly, inner, inner, outer, outer, tip, tip];
/** Ready-made loads. The first is the standard one. */
export const PRESETS: Partial<Record<Kind, { name: string; rails: Rails }[]>> = {
  raid: [{ name: 'Close in', rails: fit(null, null, 'ir', 'ir') }, { name: 'Near and far', rails: fit(null, null, 'rdr', 'ir') }, { name: 'Six missiles', rails: fit(null, 'ir', 'ir', 'ir') }],
  low: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six missiles', rails: fit(null, 'ir', 'ir', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  duel: [{ name: 'Near and far', rails: fit(null, null, 'rdr', 'ir') }, { name: 'Close in', rails: fit(null, null, 'ir', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }],
  shadow: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six missiles', rails: fit(null, 'ir', 'ir', 'ir') }, { name: 'Light and quick', rails: fit(null, null, 'ir', 'ir') }],
  rooks: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six missiles', rails: fit(null, 'ir', 'ir', 'ir') }, { name: 'Light and quick', rails: fit(null, null, 'ir', 'ir') }],
  hornets: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six missiles', rails: fit(null, 'ir', 'ir', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }],
  bombers: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  defector: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  owl: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  bear: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, null, 'ir') }],
  transport: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  strike: [{ name: 'Ground missiles', rails: fit(null, 'ag', 'ag') }, { name: 'Radar, then bombs', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Glide bombs', rails: fit(null, 'sdb', 'arm') }, { name: 'Plain bombs', rails: fit('mk', 'mk', 'arm') }, { name: 'Rockets', rails: fit(null, 'ffar', 'arm') }],
  ships: [{ name: 'Anti-ship', rails: fit(null, 'asm', 'asm') }, { name: 'Ground missiles', rails: fit(null, 'ag', 'ag') }, { name: 'Radar, then bombs', rails: fit('gbu', 'gbu', 'arm') }],
  boats: [{ name: 'Cannon and two missiles', rails: fit(null, null, 'ag') }, { name: 'Four missiles', rails: fit(null, 'ag', 'ag') }, { name: 'Rockets', rails: fit(null, null, 'ffar') }, { name: 'Cannon only', rails: fit(null, null, null) }],
  column: [{ name: 'Ground missiles', rails: fit(null, 'ag', 'ag') }, { name: 'Radar, then bombs', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Missiles and bombs', rails: fit('mk', 'ag', 'ag') }, { name: 'Glide bombs', rails: fit(null, 'sdb', 'arm') }, { name: 'Missiles and rockets', rails: fit(null, 'ffar', 'ag') }],
  radars: [{ name: 'Hunters and missiles', rails: fit(null, 'ag', 'arm') }, { name: 'Four hunters', rails: fit(null, 'arm', 'arm') }, { name: 'Hunters and bombs', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Ground missiles', rails: fit(null, 'ag', 'ag') }],
  corridor: [{ name: 'Guided bombs', rails: fit('gbu', 'gbu', null) }, { name: 'Bombs and hunters', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Six bombs', rails: fit('gbu', 'gbu', 'gbu') }, { name: 'Glide bombs', rails: fit(null, 'sdb', 'arm') }, { name: 'Ground missiles', rails: fit(null, 'ag', 'ag') }],
  depot: [{ name: 'Plain bombs to throw', rails: fit('mk', 'mk', 'arm') }, { name: 'Radar, then bombs', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Light and quick', rails: fit(null, 'mk', null) }, { name: 'Glide bombs', rails: fit(null, 'sdb', 'arm') }],
  train: [{ name: 'Missiles and bombs', rails: fit('mk', 'ag', 'ag', 'ir') }, { name: 'Ground missiles', rails: fit(null, 'ag', 'ag', 'ir') }, { name: 'Against helicopters', rails: fit('mk', 'ag', 'ir', 'ir') }, { name: 'Missiles and hunters', rails: fit(null, 'ag', 'arm', 'ir') }, { name: 'Missiles and rockets', rails: fit(null, 'ffar', 'ag', 'ir') }, { name: 'Radar, then bombs', rails: fit('gbu', 'gbu', 'arm', 'ir') }],
  ghost: [{ name: 'Ground missiles', rails: fit(null, 'ag', 'ag', 'ir') }, { name: 'Pantsir first', rails: fit(null, 'ag', 'arm', 'ir') }, { name: 'Missiles and bombs', rails: fit('gbu', 'ag', 'ag', 'ir') }, { name: 'Radar, then bombs', rails: fit('gbu', 'gbu', 'arm', 'ir') }, { name: 'Missiles and rockets', rails: fit(null, 'ffar', 'ag', 'ir') }],
  command: [{ name: 'Bombs, rockets and hunters', rails: fit('mk', 'ffar', 'arm') }, { name: 'Rockets and hunters', rails: fit(null, 'ffar', 'arm') }, { name: 'Ground missiles and hunters', rails: fit(null, 'ag', 'arm') }],
  airfield: [{ name: 'Guided bombs', rails: fit('gbu', 'gbu', null, 'ir') }, { name: 'Bombs and hunters', rails: fit('gbu', 'gbu', 'arm', 'ir') }, { name: 'Glide bombs', rails: fit(null, 'sdb', null, 'ir') }, { name: 'Ground missiles', rails: fit(null, 'ag', 'ag', 'ir') }],
  glide: [{ name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Six for far', rails: fit('rdr', 'rdr', 'rdr', 'ir') }, { name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }],
  geese: [{ name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six for far', rails: fit('rdr', 'rdr', 'rdr', 'ir') }],
  northwester: [{ name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six for far', rails: fit('rdr', 'rdr', 'rdr', 'ir') }],
  night: [{ name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six missiles', rails: fit(null, 'ir', 'ir', 'ir') }, { name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  road: [{ name: 'Far first', rails: fit('rdr', null, 'rdr', 'ir') }, { name: 'Near and far', rails: fit(null, 'ir', 'rdr', 'ir') }, { name: 'Six for far', rails: fit('rdr', 'rdr', 'rdr', 'ir') }, { name: 'Quick start', rails: fit(null, null, 'ir', 'ir') }],
  four: [{ name: 'Bombs and hunters', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Glide bombs', rails: fit(null, 'sdb', 'arm') }, { name: 'Six bombs', rails: fit('gbu', 'gbu', 'gbu') }, { name: 'Ground missiles', rails: fit(null, 'ag', 'ag') }, { name: 'Plain bombs to throw', rails: fit('mk', 'mk', 'arm') }],
  bridge: [{ name: 'Guided bombs and hunters', rails: fit('gbu', 'gbu', 'arm') }, { name: 'Six guided bombs', rails: fit('gbu', 'gbu', 'gbu') }, { name: 'Plain bombs to throw', rails: fit('mk', 'mk', 'arm') }],
  rescue: [{ name: 'Missiles for both', rails: fit(null, 'ag', 'ag', 'ir') }, { name: 'Against helicopters', rails: fit(null, 'ag', 'ir', 'ir') }, { name: 'Radar first', rails: fit(null, 'ag', 'arm', 'ir') }, { name: 'Missiles and rockets', rails: fit(null, 'ffar', 'ag', 'ir') }],
  advance: [{ name: 'Ground missiles', rails: fit(null, 'ag', 'ag', 'ir') }, { name: 'Guided bombs', rails: fit('gbu', 'gbu', null, 'ir') }, { name: 'Missiles and bombs', rails: fit('gbu', 'ag', 'ag', 'ir') }, { name: 'Radar first', rails: fit(null, 'ag', 'arm', 'ir') }, { name: 'Against helicopters', rails: fit(null, 'ag', 'ir', 'ir') }, { name: 'Glide bombs', rails: fit(null, 'sdb', null, 'ir') }],
};
/** What a wingman carries: how many of each kind. */
export type Carry = Partial<Record<Store, number>>;
/** What each wingman carries on each mission: something for the main target, and something for what gets in the way. The crew loads it while yours is loaded. */
export const WING_LOADS: Partial<Record<Kind, Carry>> = {
  raid: { ir: 4 }, low: { ir: 4 }, rooks: { ir: 4 },
  duel: { rdr: 2, ir: 2 }, shadow: { rdr: 2, ir: 2 }, hornets: { rdr: 2, ir: 2 }, bombers: { rdr: 2, ir: 2 }, transport: { rdr: 2, ir: 2 }, defector: { rdr: 2, ir: 2 }, owl: { rdr: 2, ir: 2 }, bear: { rdr: 2, ir: 2 }, glide: { rdr: 2, ir: 2 }, geese: { rdr: 2, ir: 2 }, road: { rdr: 2, ir: 2 },
  // Decided: the night is hard but fair as it is. In the large battle radar missiles were no better, over 32 flights each.
  night: { ir: 2 }, northwester: { ir: 2 },
  strike: { arm: 2, ag: 2 }, radars: { arm: 2, ag: 2 }, ships: { asm: 2 }, boats: { ag: 4 }, column: { ag: 4 }, train: { ag: 4, ir: 2 }, depot: { ag: 4 }, airfield: { ag: 4 },
  corridor: { gbu: 2, arm: 2 }, four: { gbu: 2, arm: 2 }, command: { ag: 2, arm: 2 }, bridge: { gbu: 2, arm: 2 },
  advance: { ag: 2, ir: 2 }, rescue: { ag: 2, ir: 2 }, ghost: { ag: 2, ir: 2 },
};
/** The same for a mission of a campaign, where no helicopters guard the train. */
export const wingLoad = (kind: Kind, campaign: boolean): Carry | undefined => campaign && kind === 'train' ? { ag: 4 } : WING_LOADS[kind];
/** Such a load in words, such as "2 radar missiles and 2 heat-seeking missiles". */
export const inWords = (c: Carry) => (Object.keys(c) as Store[]).filter(w => c[w]).map(w => `${c[w]} ${c[w] === 1 ? STORES[w].many.replace(/s$/, '') : STORES[w].many}`).join(' and ');
/** The same load on its stations: heat seekers at the wingtips, the rest further in. */
export function hung(c: Carry): Loadout {
  const rails: Rails = RAILS.map(() => null);
  for (const w of (Object.keys(c) as Store[]).sort((a, b) => +(b === 'ir') - +(a === 'ir'))) for (let i = RAILS.length - 1, n = c[w]!; i >= 0 && n > 0; i--) if (!rails[i] && CARRY[RAILS[i].at].includes(w)) { rails[i] = w; n--; }
  return { rails, pod: false };
}
export const standardLoad = (kind: Kind): Loadout => ({ rails: [...PRESETS[kind]?.[0].rails ?? RAILS.map(() => null)], pod: kind === 'sub' || kind === 'silent' });
export const copyLoad = (l: Loadout): Loadout => ({ ...l, rails: [...l.rails] });
/** Stations in use. */
export const missileCount = (l: Loadout) => l.rails.filter(Boolean).length;
/** What a load consists of, such as "2 radar hunters, 4 guided bombs". */
export function describe(l: Loadout) {
  const sum = new Map<Store, number>();
  for (const w of l.rails) if (w) sum.set(w, (sum.get(w) ?? 0) + STORES[w].each);
  return [...sum].map(([w, n]) => `${n} ${STORES[w].many}`).join(', ');
}
/** Seconds the ground crew needs before the jet can roll. */
export const loadingTime = (l: Loadout) => l.rails.reduce((n, w) => n + (w ? STORES[w].time : 0), 0) + (l.pod ? LOAD_TIME.pod : 0) + (l.full ? LOAD_TIME.fuel : 0);
/** Only stores that fit the mission and the station. The intercepts, the submarine hunt and the silent ship are flown unarmed. */
export const allowed = (kind: Kind, l: Loadout): Loadout => ({ rails: RAILS.map((_, i) => { const w = l.rails[i]; return w && choices(kind, i).includes(w) ? w : null; }), pod: l.pod, ...(l.full ? { full: true } : {}) });
