// One room. Exactly one browser (the host) runs the rules; everyone else sends what they want to do and
// gets the new state back. If the host drops out, the next awake player carries on from the same state.
import { newRoom, reduce, current, player, owed, canRoll, canEnd } from './engine.js';
import { choose } from './bot.js';

const INTERNAL = new Set(['tick', 'online', 'takeover']);
const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
export { store };

const WORDS = ['luchi', 'momo', 'mishti', 'adda', 'dhaak', 'ilish', 'kathi', 'ghugni', 'pantua', 'chop', 'muri', 'paan', 'posto', 'maach', 'jhol', 'kosha', 'payesh', 'nolen', 'howrah', 'ghuri', 'bhaar', 'kochu', 'shiuli'];
const pick = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const newCode = () => `${WORDS[pick(WORDS.length)]}-${100 + pick(900)}`;
export const cleanCode = (s) => String(s || '').toLowerCase().replace(/^.*#/, '').trim().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/^([a-z]+)(\d+)$/, '$1-$2').slice(0, 24);

// The seat you hold in a room is remembered by this browser. A second tab gets a seat of its own.
export async function seatId(room) {
  const key = `para.me.${room}`;
  try {
    const mine = sessionStorage.getItem(key);
    if (mine) return mine;
  } catch {}
  let first = true;
  if (navigator.locks) {
    first = await new Promise((ok) => {
      navigator.locks.request(key, { ifAvailable: true }, (lock) => { ok(!!lock); return lock ? new Promise(() => {}) : null; }).catch(() => ok(true));
    });
  }
  const id = (first && store.get(key)) || Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
  if (first) store.set(key, id);
  try { sessionStorage.setItem(key, id); } catch {}
  return id;
}

export function forgetOldRooms(keep) {
  try {
    const rooms = Object.keys(localStorage).filter((k) => k.startsWith('para.room.')).map((k) => [k, (store.get(k) || {}).at || 0]).sort((a, b) => b[1] - a[1]);
    rooms.slice(4).forEach(([k]) => { if (k !== `para.room.${keep}`) { store.del(k); store.del(k.replace('.room.', '.me.')); } });
  } catch {}
}

const newer = (a, b) => !b || a.epoch > b.epoch || (a.epoch === b.epoch && (a.hostId === b.hostId ? a.rev > b.rev : String(a.hostId) < String(b.hostId)));

// The safe default when someone's time runs out: never spends their money.
function idle(s) {
  const p = current(s);
  if (s.auction || !p) return null;
  if (owed(p)) return choose(s, p.id);
  if (s.stage === 'buy') return { type: 'pass', by: p.id };
  if (canRoll(s)) return { type: 'roll', by: p.id };
  if (canEnd(s)) return { type: 'end', by: p.id };
  return null;
}
const showTime = (ev) => ev.reduce((n, e) => n + (e.k === 'roll' ? 950 : e.k === 'move' ? (e.jump ? 700 : Math.abs(e.n) * 160 + 200) : e.k === 'card' ? 2600 : e.k === 'deal' || e.k === 'sold' ? 500 : 0), 0);

export class Session {
  // on: { state(s), chat(m), status(up), error(message), missing() }
  constructor({ room, me, solo, on }) {
    Object.assign(this, { room, me, solo: !!solo, on, state: null, people: {}, skew: 0, up: !!solo, ready: !!solo, seen: {}, net: null, auto: null, closed: false });
    const saved = store.get(`para.room.${room}`);
    if (saved && saved.s && saved.s.v === 1) this.state = saved.s;
    this.beat = setInterval(() => this.pulse(), 1000);
    this.onShow = () => this.visible();
    document.addEventListener('visibilitychange', this.onShow);
  }
  get host() { return !!this.state && this.state.hostId === this.me; }
  now() { return Date.now() + this.skew; }

  async open({ create, name, token }) {
    this.want = { name, token };
    if (create) this.state = null;
    if (create) { this.state = newRoom(this.room); this.apply({ type: 'join', by: this.me, name, token }); }
    if (this.solo) { if (this.state) { this.on.state(this.state); this.plan(); } return; }
    if (this.state && !create) this.on.state(this.state);
    await this.link();
  }
  async link() {
    const { connect } = await import('./net.js');
    if (this.closed) return;
    this.readyAt = 0; this.ready = false;
    const net = await connect(this.room, this.me, {
      onMessage: (m) => { if (this.net === net || !this.net) this.receive(m); },
      onPeople: (p) => { this.people = p; const t = Date.now(); for (const id in p) this.seen[id] = t; },
      onStatus: (up) => {
        this.up = up; this.on.status(up);
        if (up) { this.linkedAt = Date.now(); this.hello(); this.readyAt = Date.now() + 1500; } else this.ready = false;
      },
    });
    if (this.closed) return net.close();
    this.net = net;
    if (this.up) this.hello();
  }
  relink() { if (this.net) this.net.close(); this.net = null; this.up = false; this.on.status(false); return this.link(); }
  hello() { this.askedAt = Date.now(); this.send({ t: 'hello', epoch: this.state ? this.state.epoch : 0, rev: this.state ? this.state.rev : -1 }); }
  send(m) { return this.net ? this.net.send({ ...m, from: this.me }) : false; }
  share() { this.send({ t: 'state', s: this.state, now: Date.now() }); }

  receive(m) {
    if (!m || m.from === this.me) return;
    this.seen[m.from] = Date.now();
    if (m.t === 'state') {
      const s = m.s;
      if (!s || s.v !== 1 || s.room !== this.room) return;
      if (s.hostId === m.from) this.skew = m.now - Date.now();
      if (newer(s, this.state)) { this.state = s; this.auto = null; this.save(); this.on.state(s); }
      if (!player(this.state, this.me) && this.state.phase === 'lobby' && this.want && !this.left) this.act({ type: 'join', ...this.want });
      if (this.host) this.plan();
    } else if (m.t === 'hello') {
      if (!this.state) return;
      const behind = this.state.epoch > m.epoch || (this.state.epoch === m.epoch && this.state.rev >= m.rev);
      if (this.host ? this.ready || behind : this.state.hostId === m.from && behind && m.rev < this.state.rev) this.share();
    } else if (m.t === 'do') {
      if (this.host && this.ready && m.a && !INTERNAL.has(m.a.type)) this.apply({ ...m.a, by: m.from });
    } else if (m.t === 'no') { if (m.to === this.me) this.on.error(String(m.m)); }
    else if (m.t === 'chat' || m.t === 'react') this.on.chat({ t: m.t, from: m.from, m: String(m.m || '').slice(0, 160) });
  }
  talk(t, m) { this.on.chat({ t, from: this.me, m }); this.send({ t, m }); }

  // Something the person at this screen wants to do.
  act(a) {
    if (!this.state) return false;
    if (!this.solo && !this.up) { this.on.error('Reconnecting. Try again in a second.'); return false; }
    if (this.host) return this.apply({ ...a, by: this.me });
    this.send({ t: 'do', a });
    return true;
  }
  apply(a) {
    let s;
    try { s = reduce(this.state, a, { now: Date.now() }); } catch (e) {
      const m = e.constructor === Error ? e.message : 'That didn’t work.';
      if (e.constructor !== Error) console.error(e);
      if (a.by === this.me) this.on.error(m); else if (a.by && !String(a.by).startsWith('bot-')) this.send({ t: 'no', to: a.by, m });
      return false;
    }
    this.state = s; this.skew = 0;
    this.save(); this.share(); this.on.state(s); this.plan();
    return true;
  }
  save() { store.set(`para.room.${this.room}`, { at: Date.now(), s: this.state }); }

  // Host only: line up whatever happens next without a person.
  plan() {
    clearTimeout(this.timer);
    const s = this.state;
    if (!this.host || this.closed || s.phase !== 'play') return;
    const quiet = Math.max(0, (this.busyUntil || 0) - Date.now());
    const show = showTime(s.ev);
    if (show) this.busyUntil = Date.now() + show + quiet;
    const wait = Math.max(0, (this.busyUntil || 0) - Date.now());
    let a = null, delay = 0;
    if (s.auction) {
      const bots = s.players.filter((p) => p.bot && !p.out).sort(() => Math.random() - 0.5);
      for (const p of bots) if ((a = choose(s, p.id))) break;
      delay = 800 + Math.random() * 1500;
      const left = s.auction.ends - Date.now();
      if (!a || left < wait + delay) { a = { type: 'tick' }; delay = Math.max(0, left + 30) - wait; }
    } else for (const p of s.players) if (p.bot && (a = choose(s, p.id))) { delay = 900 + Math.random() * 500; break; }
    if (a) this.timer = setTimeout(() => { if (!this.host || !(this.ready || this.solo) || this.apply(a)) return; const p = current(this.state), b = p && p.bot && idle(this.state); if (b) this.apply(b); }, wait + Math.max(0, delay));
  }

  pulse() {
    const t = Date.now(), s = this.state;
    if (this.closed || this.solo && !s) return;
    if (!this.solo) {
      if (!this.up) return;
      for (const id in this.people) this.seen[id] = t;
      if (!s) { if (t - this.askedAt > 2500) this.hello(); if (t - this.linkedAt > 6000) this.on.missing(); return; }
      if (!this.ready && this.readyAt && t > this.readyAt) { this.ready = true; if (this.host) { this.share(); this.plan(); } }
      if (!this.ready) return;
      const h = this.people[s.hostId];
      if (this.host || (h && (h.awake || s.phase !== 'play'))) this.hostOk = t;
      this.hostOk = Math.max(this.hostOk || 0, this.linkedAt);
      if (!this.host) {
        // A late joiner whose request got lost asks again.
        if (s.phase === 'lobby' && !this.left && !player(s, this.me) && t - this.askedAt > 2500) this.hello();
        const heir = s.players.find((p) => (!p.bot || p.away) && !p.out && this.people[p.id] && this.people[p.id].awake) || s.players.find((p) => !p.bot && this.people[p.id] && this.people[p.id].awake);
        if (heir && heir.id === this.me && t - this.hostOk > (s.phase === 'play' ? 8000 : 90000)) this.apply({ type: 'takeover', id: this.me });
        return;
      }
      const ids = s.players.filter((p) => p.id === this.me || t - (this.seen[p.id] || this.linkedAt) < 7000).map((p) => p.id);
      if (s.players.some((p) => (!p.bot || p.away) && p.online !== ids.includes(p.id))) return void this.apply({ type: 'online', ids });
    }
    if (s.phase !== 'play') return;
    if (s.auction) { if (t > s.auction.ends + 1500) this.apply({ type: 'tick' }); return; }
    const p = current(s), key = `${s.round}.${s.cur}`;
    if (p.bot || t < (this.busyUntil || 0)) return;
    const gone = !p.online && t - (this.seen[p.id] || this.linkedAt || 0) > 25000;
    if (gone || (s.deadline && t > s.deadline + 400)) this.auto = key;
    if (this.auto === key) { const a = idle(s); if (a) this.apply(a); }
  }

  // Phones cut the connection when the app is in the background, so start fresh on the way back.
  visible() {
    if (this.solo || this.closed) return;
    if (document.hidden) { this.hidAt = Date.now(); if (this.net) this.net.seen(); return; }
    if (this.hidAt && Date.now() - this.hidAt > 12000) this.relink();
    else if (this.net) { this.net.seen(); this.hello(); }
  }
  close() {
    this.closed = true; clearInterval(this.beat); clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onShow);
    if (this.net) this.net.close();
  }
}
