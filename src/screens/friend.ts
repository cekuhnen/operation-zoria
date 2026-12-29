import { type Farewell, Room, type Shared, type Wire, readCode } from '../net/room';
import { type Door, enterRoom, openRoom } from '../net/wire';
import { Sortie, type Task, placeOf } from '../sim/sortie';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
declare const __BUILD__: string;

/** What the game does when something happens in the room for two. */
export interface Friend {
  /** The mission that is on the briefing table, for the one who opens the room. */
  task: () => Task | null;
  /** Lead has chosen a mission. */
  brief: (t: Shared) => void;
  start: (crew: number) => void;
  pause: (on: boolean) => void;
  over: () => void;
  flight: Room['onFlight'];
  gone: (why: Farewell) => void;
}
const GONE: Record<Farewell, string> = {
  left: 'Your friend has left.',
  lost: 'The connection to your friend is lost.',
  version: 'Your friend has another version of the game. Reload the page on both computers, then try again.',
};
let act: Friend, door: Door | null = null, code = '', note = '', busy = false;
/** The room, as long as somebody else is in it. */
export let room: Room | null = null;
/** Two fly together, or are about to. */
export const paired = () => !!room?.joined;

const shared = (t: Task): Shared => ({ kind: t.kind, place: placeOf(t), seed: t.seed, level: t.level, sky: t.sky ?? 'day' });
/** Lead's mission is told to the other player, also when it changes. */
export function offer(t: Task) {
  if (!room) return;
  const was = room.task, same = !!was && was.kind === t.kind && was.place === placeOf(t) && was.seed === t.seed && was.level === t.level;
  // Back from the shelter to the orders: nothing new, but whoever reads is not ready.
  if (same) { if (room.ready) room.setReady(false); return; }
  if (room.leads && Sortie.shares(t.kind) && !t.step) room.choose(shared(t)); else leaveRoom();
}

function enter(w: Wire, leads: boolean) {
  door = null; busy = false; note = '';
  const r = room = new Room(leads, w, __BUILD__, () => performance.now() / 1000, () => document.hidden), t = act.task();
  r.onChange = paint; r.onTask = x => act.brief(x); r.onStart = c => act.start(c); r.onPause = on => act.pause(on); r.onOver = () => act.over(); r.onFlight = x => act.flight(x);
  r.onGone = why => { room = null; code = ''; note = GONE[why]; paint(); act.gone(why); };
  if (leads && t) r.choose(shared(t));
  paint();
}
function open() {
  leaveRoom(); note = ''; busy = true;
  door = openRoom({ code: c => { code = c; busy = false; paint(); $('brief-pair').scrollIntoView({ block: 'end' }); }, line: w => enter(w, true), fail: why => { door = null; busy = false; code = ''; note = why; paint(); } });
  paint();
  $('brief-pair').scrollIntoView({ block: 'end' }); $('pair-close').focus();
}
/** Go in with a code that somebody has typed. */
function join(typed: string) {
  const c = readCode(typed);
  leaveRoom();
  if (!c) { note = 'A code has six letters and digits, for example K7PM4X.'; paint(); return; }
  note = ''; busy = true;
  door = enterRoom(c, { line: w => enter(w, false), fail: why => { door = null; busy = false; note = why; paint(); } });
  paint();
}
/** You go your own way. */
export function leaveRoom() {
  door?.close(); room?.leave();
  door = room = null; code = note = ''; busy = false;
  paint();
}

/** The link that brings a friend straight to the field with the code filled in. */
const link = () => `${location.origin}${location.pathname}#join=${code}`;
/** The code from such a link, once. */
export function invited() {
  const c = readCode(/^#join=(.+)$/.exec(location.hash)?.[1] ?? '');
  if (location.hash.startsWith('#join')) history.replaceState(null, '', location.pathname + location.search);
  if (c) $<HTMLInputElement>('join-code').value = c;
  return !!c;
}

/** What the pages say about the other player. */
export function paint() {
  const t = act?.task() ?? null, together = !!room, joined = paired(), lead = room?.leads ?? !!code;
  // The briefing
  const may = !!t && Sortie.shares(t.kind) && !t.step;
  $('brief-pair').hidden = !may || !(together || code || busy || note);
  $('pair-open').hidden = !may || together || !!code || busy;
  $('pair-close').hidden = !(together || code || busy);
  $('pair-close').textContent = joined ? 'Leave your friend' : 'Fly without a friend';
  $('pair-room').hidden = !code || together;
  $('pair-code').textContent = code;
  $('pair-copy').textContent = 'Copy a link for your friend';
  $('pair-text').textContent = note || (joined ? lead ? 'Your friend is here and flies as Two. Choose your load when you have read the orders.' : 'You fly as Two, beside your friend in Lead\'s jet. Choose your load when you have read the orders.'
    : together ? 'Your friend is coming in.' : code ? 'Your friend goes to Operations on their own computer and types this code. Keep this page open.' : busy ? 'Opening a room...' : '');
  for (const id of ['brief-sky', 'fresh']) $<HTMLButtonElement>(id).disabled = joined && !lead;
  // Operations
  $<HTMLButtonElement>('join-go').disabled = busy || together;
  $('join-go').textContent = busy && !code ? 'Connecting...' : 'Join';
  $('join-text').textContent = joined ? lead ? 'Your friend is waiting. Choose Dogfight or Wild geese.' : 'You are in. Your friend chooses the mission.' : note;
  // Arming and debriefing
  const wait = !joined ? '' : room!.ready ? 'You are ready. Waiting for your friend.' : room!.friendReady ? 'Your friend is ready and waits for you.' : room!.friendFlying ? 'Your friend is still flying.' : 'Both take off together, as soon as both are ready.';
  $('arm-friend').textContent = $('debrief-friend').textContent = wait;
  $('arm-go').textContent = !joined ? 'Go to the runway' : room!.ready ? 'Wait, I am not ready' : 'I am ready';
  $('again').textContent = !joined ? 'Fly again' : room!.ready ? 'Wait, I am not ready' : 'Fly again together';
}

export function setUpFriend(actions: Friend) {
  act = actions;
  $('pair-open').onclick = open;
  $('pair-close').onclick = () => { const guest = room && !room.leads; leaveRoom(); if (guest) act.gone('left'); $('pair-open').focus(); };
  $('pair-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(link()); $('pair-copy').textContent = 'Copied'; } catch { $('pair-text').textContent = `Send your friend this link: ${link()}`; }
  };
  $<HTMLFormElement>('join').onsubmit = e => { e.preventDefault(); join($<HTMLInputElement>('join-code').value); };
  setInterval(() => room?.beat(), 1000);
  addEventListener('pagehide', () => room?.leave());
  paint();
}
