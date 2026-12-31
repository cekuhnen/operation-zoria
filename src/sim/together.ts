import { SHOT, type Duel } from './duel';
import type { Flight } from './flight';
import { Joint } from './joint';
import { type Vec3, len, v3 } from './math';
import { Partner, packExtra, packJet } from './partner';
import type { Voice } from './radio';
import { type Json, type Link, type Loss, flat, line, numbers, vec } from './shared';
import type { Sortie } from './sortie';
import { type Bullet, type Hit, type Missile, HOMING, SEEKERS } from './weapons';

/** Times a second that places are told, and seconds between two looks at what changes only now and then. */
export const RATE = { places: 20, facts: 0.1 };
/** Missiles of the other player get numbers from here on, so that they are never mistaken for your own. */
const THEIRS = 10000;
/** More than this in one message is no honest message. */
const MOST = 2000;
const VOICES: Voice[] = ['GROUND', 'TWO', 'THREE', 'LEAD', 'FALK', 'YAVIR', 'KALYNA', 'HAUKKA', 'KORP'];
const HOW = ['blast', 'break', 'engine', 'guidance', 'left', 'hit'];
const away = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));

/** `fast`: only the newest one counts, and one that comes late may be dropped. The others all arrive, in order. */
export type Send = (fast: boolean, message: Json) => void;

/**
 * Tells the other player's computer what happened in this flight, and puts what comes from there into this one. The messages are short lists;
 * every one is checked before it is used, because it comes from outside.
 */
export class Together implements Link {
  readonly partner: Partner;
  /** Whatever happens in the mission is watched by comparing it with what has been told already. */
  private facts = new Map<string, string>();
  private events: Json[] = [];
  private seen = new WeakSet<object>();
  /** Missiles in the air: the last target that both sides know, and whether their end has been told. */
  private aloft = new Map<Missile, { target: number; done: boolean }>();
  private due = 0;
  private look = 0;
  private count = 0;
  private newest = -1;
  /** For the delay on the line: the smallest gap between the two clocks so far, half the way there and back, and the last message from there. */
  private gap = Infinity;
  private trip = 0.05;
  private heard: { sent: number; at: number } | null = null;
  /** The other side is there and listens. */
  open = false;
  private jet: Flight | null = null;
  private hello = 0;
  private over = false;

  constructor(private readonly run: Sortie, readonly leads: boolean, private readonly send: Send, /** Seconds, on this computer's own clock. */ private readonly clock: () => number, /** Which flight this is. What was sent in an earlier one is not for this one. */ private readonly flight = 0) {
    this.partner = run.wings.find((w): w is Partner => w instanceof Partner && w.human)!;
    this.mission.link = this;
    run.radio.onSay = (from, text, urgent) => { if (this.leads && from === 'THREE') this.events.push(['c', from, text, urgent]); };
  }
  private get mission() { return this.run.mission as Duel; }
  /** Seconds that a message takes. */
  get delay() { return this.trip; }
  /** Your number and the other player's change places on the way. */
  private readonly mark = (n: number) => n === 0 ? 1 : n === 1 ? 0 : n;

  // What this computer decides
  hit(h: Hit) { this.events.push(['h', h.target, h.by, h.kind ?? '', h.off ? flat(h.off) : null, h.way ? flat(h.way) : null]); }
  lost(l: Loss) {
    // Shown before it falls: the damage that ended it.
    this.tell();
    this.events.push(['d', l.what, l.i, l.how, l.credit ?? '', l.by ?? '', l.mate ?? 0, l.helper ?? '']);
  }

  /** Calls that this mission is about to put on the radio. */
  overhear() {
    const m = this.mission;
    if (this.leads && m instanceof Joint) for (const c of m.calls) if (!c.own) this.events.push(['c', c.from ?? 'GROUND', c.text, c.urgent]);
  }
  /** After every step. `s`: your jet, also when it is lost. */
  step(s: Flight, dt: number) {
    if (this.over) return;
    this.jet = s;
    this.knock(dt);
    this.watch(s);
    if (!this.open) { this.events = []; return; }
    if ((this.look -= dt) <= 0) { this.look = RATE.facts; this.tell(); }
    if ((this.due -= dt) > 0) return;
    this.due = Math.max(0, this.due + 1 / RATE.places);
    this.flush();
    const m = this.mission, now = this.clock(), was = this.heard;
    this.send(true, ['f', this.flight, this.count++, now, m.time, was ? [was.sent, now - was.at] : [], m.watching || s.crashed ? null : packJet(s), this.leads ? m.motions() : null, this.flock]);
  }
  /** Until the other side has answered, only a knock at the door. */
  knock(dt: number) { if (!this.open && (this.hello -= dt) <= 0) { this.hello = 0.5; this.send(false, ['hi', this.flight, false]); } }
  private flush() { if (this.events.length) this.send(false, ['s', this.flight, this.clock(), this.events.splice(0)]); }
  /** What is new among the things that change now and then. */
  private tell() {
    const m = this.mission, e = packExtra({ missiles: m.weapons.count('ir') + m.weapons.count('rdr'), rounds: m.weapons.rounds, target: m.selected, emits: m.radar.emits, locks: m.fighters.filter(b => !b.gone && m.locks(b)).map(b => b.id), stores: m.weapons.stores, down: m.watching || !!this.jet?.crashed, damage: m.damage });
    const all = new Map<string, Json>([...(this.leads ? [...m.facts(), ['-begun', !this.run.holding] as [string, Json]] : []), ['-known', m.knowledge()], ['-jet', e[0]], ['-body', e[1]]]);
    for (const w of this.leads ? this.run.wings : []) if (!w.human) {
      const [more, body] = packExtra({ missiles: w.missiles, rounds: w.rounds, target: w.target, emits: true, locks: [], stores: m.weapons.stores, down: w.down, damage: w.damage });
      all.set(`-wing${w.who.mark}`, more); all.set(`-hull${w.who.mark}`, body);
    }
    for (const [name, x] of all) { const text = JSON.stringify(x); if (this.facts.get(name) !== text) { this.facts.set(name, text); this.events.push(['=', name, x]); } }
  }
  /** Where Three is, for the second player. */
  private get flock(): Json { return this.leads ? this.run.wings.filter(w => !w.human).map(w => w.down ? null : [w.who.mark, packJet({ ...w.body, door: w.door, pos: w.pos, vel: w.vel, wheels: w.gear, power: 0.7, burning: w.thrusts })]) : null; }

  /** What has been fired, dropped, fooled or used up since the last step. */
  private watch(s: Flight) {
    const m = this.mission, w = m.weapons;
    for (const x of w.flying) this.missile(x, false, s);
    for (const x of m.missiles) this.missile(x, true, s);
    for (const [x] of this.aloft) if (!w.flying.includes(x) && !m.missiles.includes(x)) this.aloft.delete(x);
    const fresh: Json[] = [], add = (tag: number, list: Bullet[], squad = '') => { for (const b of list) if (!b.far && !this.seen.has(b)) { this.seen.add(b); fresh.push([tag, ...flat(b.pos), ...flat(b.vel), b.life ?? 0, squad]); } };
    add(2, w.bullets.filter(b => !b.mate));
    if (this.leads) {
      add(0, m.bullets);
      add(3, w.bullets.filter(b => b.mate));
      if (m instanceof Joint) add(1, m.rounds, m.cover?.squad.name);
    }
    if (fresh.length) this.events.push(['b', fresh]);
    for (const f of m.flares) if (!this.seen.has(f)) { this.seen.add(f); this.events.push(['v', flat(f.pos), flat(f.vel)]); }
  }
  private missile(x: Missile, theirs: boolean, s: Flight) {
    const known = this.aloft.get(x), id = x.id >= THEIRS ? x.id - THEIRS : x.id, m = this.mission;
    if (!known) {
      this.aloft.set(x, { target: x.target, done: x.spent });
      if (!x.far && !(theirs && !this.leads)) this.events.push(['m', theirs, id, x.kind ?? '', theirs ? this.mark(x.target) : x.target, x.mate ?? 0, x.pair === true, x.post === true, x.squad ?? '', x.own ? 1 : 0, x.from ? flat(x.from) : null, flat(x.pos), flat(x.vel), x.age]);
      return;
    }
    // Whoever it flies at decides about it. What was fired at an enemy belongs to the shooter, but the enemy may fool it.
    const mine = theirs ? known.target === 0 || this.leads && known.target !== 1 : !x.far;
    if (x.target !== known.target) {
      if (mine || !theirs && this.leads) this.events.push(['l', theirs, id, !!x.far, flat(x.vel)]);
      known.target = x.target;
    }
    if (!x.spent || known.done) return;
    known.done = true;
    const at = theirs ? [s, ...m.wings].some(j => away(j.pos, x.pos) < 60) || m instanceof Joint && m.covers.some(g => g.jets.some(j => away(j.pos, x.pos) < 60)) : m.fighters.some(b => away(b.pos, x.pos) < 60);
    if (mine && !x.tired || theirs && away(s.pos, x.pos) < 40) this.events.push(['x', theirs, id, !!x.far, at || !!x.burst, flat(x.pos)]);
  }

  // What comes from the other computer
  take(x: Json) {
    if (!Array.isArray(x) || this.over || x[1] !== this.flight) return;
    const m = this.mission, now = this.clock();
    if (x[0] === 'hi') {
      // It has only just come, or come back: it needs to hear everything from the beginning.
      if (x[2] !== true) { this.facts.clear(); for (const [q, k] of this.aloft) if (!q.far && !k.done && !(m.missiles.includes(q) && !this.leads)) this.aloft.delete(q); this.send(false, ['hi', this.flight, true]); }
      this.open = true;
      return;
    }
    if (!this.open) return;
    if (x[0] === 'f') {
      const [, , n, sent, at] = x;
      if (typeof n !== 'number' || typeof sent !== 'number' || typeof at !== 'number' || n <= this.newest) return;
      const late = this.late(sent, now);
      this.newest = n;
      this.heard = { sent, at: now };
      const back = numbers(x[5], 2);
      if (back) { const trip = Math.max(0, (now - back[0] - back[1]) / 2); if (trip < 3) this.trip += (Math.min(trip, 1) - this.trip) * 0.1; }
      if (x[6]) this.partner.report(x[6], at, late);
      if (this.leads) return;
      if (Array.isArray(x[7])) m.moved(x[7], at, late, this.mark);
      if (Array.isArray(x[8])) for (const w of x[8].slice(0, 4)) if (Array.isArray(w)) { const p = m.wings.find(q => q.who.mark === w[0]); if (p instanceof Partner && !p.human) p.report(w[1], at, late); }
      return;
    }
    if (x[0] !== 's' || !Array.isArray(x[3]) || x[3].length > MOST) return;
    const late = typeof x[2] === 'number' ? this.late(x[2], now) : this.trip;
    for (const e of x[3]) if (Array.isArray(e)) this.event(e, late);
  }
  /** Seconds since a message was sent: half the way there and back, and what it took longer than the quickest one. */
  private late(sent: number, now: number) {
    // The two clocks may drift apart a little.
    this.gap = Math.min(this.gap + 0.0002, now - sent);
    return Math.min(1, this.trip + (now - sent - this.gap));
  }
  private find(theirs: Json, id: Json, far: Json) {
    // What is far away for the other side is your own, and the other way round. What nobody of the two fired has one number everywhere.
    const m = this.mission, n = Number(id);
    if (theirs === true) return m.missiles.find(q => q.id === n);
    return far === true ? m.weapons.flying.find(q => !q.far && q.id === n) : m.weapons.flying.find(q => q.far && (q.id === n + THEIRS || q.id === n && q.id >= 450));
  }
  private event(e: Json[], late: number) {
    const m = this.mission, w = m.weapons;
    switch (e[0]) {
      case '=': this.fact(e[1], e[2]); return;
      case 'b': {
        if (!Array.isArray(e[1])) return;
        for (const r of e[1].slice(0, 200)) {
          const n = Array.isArray(r) ? numbers(r.slice(0, 8), 8) : null;
          if (!n) continue;
          const vel = vec(n, 4), pos = v3(n[1] + vel.x * late, n[2] + vel.y * late, n[3] + vel.z * late), b: Bullet = { pos, vel, age: late, ...(n[7] > 0 ? { life: Math.min(6, n[7]) } : {}) };
          this.seen.add(b);
          if (n[0] === 2) w.bullets.push({ ...b, far: true, mate: 1 });
          else if (this.leads) continue;
          else if (n[0] === 0) m.bullets.push(b);
          else if (n[0] === 3) w.bullets.push({ ...b, far: true, mate: 2 });
          else if (m instanceof Joint) { const own = { ...b, squad: line((r as Json[])[8], 20) }; m.rounds.push(own); }
        }
        return;
      }
      case 'm': this.launched(e, late); return;
      case 'l': {
        const q = this.find(e[1], e[2], e[3]), vel = numbers(e[4], 3), known = q && this.aloft.get(q);
        if (!q || q.spent) return;
        if (e[1] !== true && !q.far) { if (vel) q.vel = vec(vel); if (q.target >= 0) m.news = `The missile followed its ${q.kind === 'rdr' ? 'chaff' : 'flares'}`; }
        q.target = -1;
        if (known) known.target = -1;
        return;
      }
      case 'x': {
        const q = this.find(e[1], e[2], e[3]), at = numbers(e[5], 3), known = q && this.aloft.get(q);
        if (known) known.done = true;
        if (!q || q.spent) return;
        q.spent = true;
        if (e[4] === true && at) { q.pos = vec(at); if (e[1] === true) m.goOff(vec(at), 9); else if (SEEKERS[q.kind ?? 'ir'].blast) w.bangs.push({ pos: vec(at), size: SEEKERS[q.kind ?? 'ir'].blast, by: q.kind ?? 'ir' }); else m.goOff(vec(at), HOMING.size); }
        return;
      }
      case 'h': {
        const n = e[1], off = numbers(e[4], 3), way = numbers(e[5], 3), kind = e[3] === 'rdr' || e[3] === 'ir' ? e[3] : undefined;
        if (!this.leads || typeof n !== 'number' || !Number.isInteger(n)) return;
        const told = m.hitElsewhere({ target: n, by: e[2] === 'gun' ? 'gun' : 'missile', ...(kind ? { kind } : {}), wing: true, mate: 1, pos: v3(), ...(off ? { off: vec(off) } : {}), ...(way ? { way: vec(way) } : {}) });
        if (told) this.events.push(['n', told.replace(`${this.partner.who.name}'s missile`, 'Your missile')]);
        return;
      }
      case 'd': {
        const [, what, i, how, credit, by, mate, helper] = e;
        if (this.leads || typeof i !== 'number' || !HOW.includes(how as string)) return;
        // Your own work comes back as the work of a wingman, and the first player's as their own.
        const own = credit === 'wing' && mate === 1, lead = credit === 'gun' || credit === 'missile';
        m.lostElsewhere({ what: what as Loss['what'], i, how: how as string, by: line(by, 10), credit: own ? by === 'missile' ? 'missile' : 'gun' : lead ? 'wing' : line(credit, 10), ...(own ? {} : lead ? { mate: 1 } : mate ? { mate: Number(mate) } : {}), ...(helper ? { helper: line(helper, 20) } : {}) });
        return;
      }
      case 'c': if (VOICES.includes(e[1] as Voice)) this.run.radio.say(e[1] as Voice, line(e[2]), e[3] === true, 8); return;
      case 'n': m.news = line(e[1]); return;
      case 'v': { const pos = numbers(e[1], 3), vel = numbers(e[2], 3); if (pos && vel && m.flares.length < 200) { const f = { pos: vec(pos), vel: vec(vel), age: late }; this.seen.add(f); m.flares.push(f); } }
    }
  }
  private launched(e: Json[], late: number) {
    const [, theirs, id, kind, target, mate, pair, post, squad, own] = e, m = this.mission, from = numbers(e[10], 3), pos = numbers(e[11], 3), vel = numbers(e[12], 3), age = e[13];
    if (typeof id !== 'number' || typeof target !== 'number' || typeof age !== 'number' || !pos || !vel) return;
    if (theirs === true && this.leads || kind !== '' && kind !== 'ir' && kind !== 'rdr') return;
    // Fired by the other player, unless a wingman or an ally did.
    const player = !mate && !pair && !post, n = theirs !== true && player ? id + THEIRS : id, list = theirs === true ? m.missiles : m.weapons.flying;
    if (list.some(q => q.id === n)) return;
    const v = vec(vel), p = vec(pos), x: Missile = {
      id: n, target, age: age + late, spent: false, trail: [], pos: v3(p.x + v.x * late, p.y + v.y * late, p.z + v.z * late), vel: v, ...(from ? { from: vec(from) } : {}),
      ...(theirs === true ? own === 1 ? { own: SHOT } : {} : { far: true as const, wing: true, kind: kind === 'rdr' ? 'rdr' : 'ir', ...(player ? { mate: 1 } : mate ? { mate: Number(mate) } : {}), ...(pair ? { pair: true, squad: line(squad, 20) } : {}), ...(post ? { post: true } : {}) }),
    };
    this.aloft.set(x, { target, done: false });
    list.push(x);
    if (theirs === true && target === 0) m.log.push('Missile fired at you');
  }
  private fact(name: Json, x: Json) {
    if (typeof name !== 'string') return;
    const m = this.mission, p = this.partner, wing = () => m.wings.find((w): w is Partner => w instanceof Partner && !w.human && w.who.mark === Number(name.slice(5)));
    if (name === '-known') m.learn(x);
    else if (name === '-jet') p.tellMore(x);
    else if (name === '-body') p.wear(x);
    else if (this.leads) return;
    else if (name === '-begun') { if (x === true) this.run.begun = true; }
    else if (name.startsWith('-wing')) wing()?.tellMore(x);
    else if (name.startsWith('-hull')) wing()?.wear(x);
    else m.fact(name, x);
  }

  /** Say the last things, for instance that your jet is lost or that you have landed. */
  finish() { if (this.over || !this.open) return; this.tell(); this.flush(); }
  /** The other player is gone. This computer flies everybody from now on, the other jet too, unless it was lost or `stays` where it has landed. */
  close(stays = false) {
    if (this.over) return;
    this.over = true;
    const { run, mission: m } = this;
    run.radio.onSay = null;
    run.wings.forEach((w, i) => { if (w instanceof Partner && !w.down && !(stays && w.human)) run.wings[i] = w.relieve(w.who.name === 'Lead' ? { ...w.who, side: -1 } : w.who); });
    m.wings = [...run.wings];
    m.inherit();
  }
}
