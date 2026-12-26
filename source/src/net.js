// Online play for up to three players. The host's browser runs the game; friends connect browser-to-browser (WebRTC).
// A room code maps to the host's peer id on the free public PeerJS signaling service. `?net=local` uses a
// same-browser transport for testing, and `?peer=host:port` points at a self-hosted signaling server.
import { Peer } from 'peerjs';

const PREFIX = 'spark7-v1-', PROTO = 3, MAXP = 3;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const qs = new URLSearchParams(location.search);
const mkCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');

// ---- transports: each yields "links" with send(obj), close(), onData, onClose ----
function peerOpts() {
  const p = qs.get('peer'); if (!p) return { debug: 0 };
  const [host, port] = p.split(':'); return { host, port: +port || 9000, path: '/', secure: false, debug: 0 };
}
function wrapConn(conn) {
  const link = { send(o) { if (conn.open) { try { conn.send(o); } catch (e) { } } }, close() { try { conn.close(); } catch (e) { } }, onData: null, onClose: null, open: false };
  conn.on('data', (d) => link.onData && link.onData(d));
  const closed = () => { if (!link.dead) { link.dead = true; link.onClose && link.onClose(); } };
  conn.on('close', closed); conn.on('error', closed);
  conn.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed' || s === 'disconnected') setTimeout(() => { if (!conn.open) closed(); }, 4000); });
  return link;
}
// connection diagnostics for the ?nettest page
const dbg = (m) => { if (net.debug) net.debug(m); };
function watch(conn, tag) {
  const pc = conn.peerConnection; if (!pc || !net.debug) return; const seen = new Set();
  pc.addEventListener('icecandidate', (e) => { if (!e.candidate) { dbg(tag + ': candidates done (' + ([...seen].join(', ') || 'none') + ')'); return; } const t = e.candidate.type + '/' + e.candidate.protocol + (/\.local/.test(e.candidate.address || '') ? '/mdns' : ''); seen.add(t); });
  pc.addEventListener('iceconnectionstatechange', () => dbg(tag + ': ice ' + pc.iceConnectionState));
}
const PeerT = {
  host(onLink) {
    return new Promise((res, rej) => {
      let tries = 0;
      const attempt = () => {
        const code = mkCode(), peer = new Peer(PREFIX + code, peerOpts());
        let done = false;
        const to = setTimeout(() => { if (!done) { done = true; peer.destroy(); rej(new Error('Could not reach the matchmaking service. Check your internet connection and try again.')); } }, 15000);
        peer.on('open', () => { if (done) return; done = true; clearTimeout(to); res({ code, close: () => peer.destroy() }); });
        peer.on('connection', (conn) => { dbg('host: incoming connection'); watch(conn, 'host'); conn.on('open', () => onLink(wrapConn(conn))); });
        peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 1500); });
        peer.on('error', (e) => {
          if (done) return;
          if (e.type === 'unavailable-id' && tries++ < 5) { clearTimeout(to); done = true; peer.destroy(); attempt(); return; }
          done = true; clearTimeout(to); peer.destroy(); rej(new Error('Could not start an online room (' + e.type + ').'));
        });
      };
      attempt();
    });
  },
  join(code) {
    return new Promise((res, rej) => {
      const peer = new Peer(peerOpts()); let done = false;
      const fail = (m) => { if (!done) { done = true; clearTimeout(to); peer.destroy(); rej(new Error(m)); } };
      const to = setTimeout(() => fail('Could not connect to room ' + code + '. Check the code and try again.'), 20000);
      peer.on('open', () => {
        dbg('guest: signaling ok');
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }); watch(conn, 'guest');
        conn.on('open', () => { if (done) return; done = true; clearTimeout(to); const l = wrapConn(conn); l.destroy = () => peer.destroy(); res(l); });
        conn.on('error', () => fail('Connection to the room failed.'));
      });
      peer.on('error', (e) => { dbg('guest: peer error ' + e.type); fail(e.type === 'peer-unavailable' ? 'Room ' + code + ' was not found. Ask the host for the current code.' : 'Could not connect (' + e.type + ').'); });
    });
  },
};
// Same-browser transport (tabs on one device) used by automated tests.
const LocalT = {
  host(onLink) {
    const code = qs.get('code') || mkCode(), ch = new BroadcastChannel(PREFIX + code), links = {};
    ch.onmessage = (ev) => {
      const m = ev.data; if (m.to !== 'host') return;
      if (m.k === 'hello') { const l = links[m.from] = { send: (o) => ch.postMessage({ to: m.from, k: 'd', d: o }), close: () => { ch.postMessage({ to: m.from, k: 'bye' }); delete links[m.from]; }, onData: null, onClose: null }; ch.postMessage({ to: m.from, k: 'ok' }); onLink(l); }
      else if (m.k === 'd') links[m.from] && links[m.from].onData && links[m.from].onData(m.d);
      else if (m.k === 'bye') { const l = links[m.from]; delete links[m.from]; l && l.onClose && l.onClose(); }
    };
    return Promise.resolve({ code, close: () => { for (const k in links) ch.postMessage({ to: k, k: 'bye' }); ch.close(); } });
  },
  join(code) {
    return new Promise((res, rej) => {
      const ch = new BroadcastChannel(PREFIX + code), me = 'c' + Math.random().toString(36).slice(2, 8);
      const l = { send: (o) => ch.postMessage({ to: 'host', from: me, k: 'd', d: o }), close: () => { try { ch.postMessage({ to: 'host', from: me, k: 'bye' }); ch.close(); } catch (e) { } }, onData: null, onClose: null };
      const to = setTimeout(() => { ch.close(); rej(new Error('Room ' + code + ' was not found.')); }, 3000);
      ch.onmessage = (ev) => { const m = ev.data; if (m.to !== me) return; if (m.k === 'ok') { clearTimeout(to); res(l); } else if (m.k === 'd') l.onData && l.onData(m.d); else if (m.k === 'bye') l.onClose && l.onClose(); };
      ch.postMessage({ to: 'host', from: me, k: 'hello' });
      addEventListener('pagehide', () => l.close());
    });
  },
};
const T = qs.get('net') === 'local' ? LocalT : PeerT;

export const net = {
  online: false, isHost: true, id: 0, code: '', players: [], handlers: {}, links: new Map(), link: null, room: null, timeOff: 0, _bestRtt: 1e9,
  lobby: { mode: 'adv', level: 0, track: 0, cup: false, bots: 5, diff: 1, laps: 3, state: 'lobby' },
  onLobby: null, onLost: null, onLeave: null, onJoin: null,

  now() { return performance.now() / 1000 + this.timeOff; },
  on(type, fn) { this.handlers[type] = fn; },
  me() { return this.players.find((p) => p.id === this.id) || this.players[0]; },
  count() { return this.players.length; },
  _dispatch(m, from) { const h = this.handlers[m.t]; if (h) { try { h(m.d, from); } catch (e) { console.error('net handler', m.t, e); } } },

  // start a solo session (no networking) — same code path as hosting
  solo(me) { this.leave(); this.players = [{ id: 0, ...me }]; this.id = 0; this.isHost = true; this.online = false; this.lobby.state = 'lobby'; },

  async host(me) {
    this.leave(); this.isHost = true; this.id = 0; this.players = [{ id: 0, ...me }]; this.lobby.state = 'lobby';
    this.room = await T.host((link) => this._onLink(link));
    this.code = this.room.code; this.online = true; this.timeOff = 0;
    return this.code;
  },
  _onLink(link) {
    let pid = -1;
    link.onData = (m) => {
      if (!m || typeof m.t !== 'string') return;
      if (m.t === 'hello') {
        if (pid >= 0) return;
        if (m.d.v !== PROTO) { link.send({ t: 'deny', d: 'This room is running a different version of the game. Everyone should refresh the page.' }); return; }
        if (this.lobby.state !== 'lobby') { link.send({ t: 'deny', d: 'That game is already in progress. Ask the host to return to the lobby.' }); return; }
        if (this.players.length >= MAXP) { link.send({ t: 'deny', d: 'That room is full (3 players).' }); return; }
        pid = [1, 2].find((i) => !this.players.some((p) => p.id === i));
        this.links.set(pid, link);
        this.players.push({ id: pid, name: String(m.d.name || 'Hero').slice(0, 14), hero: m.d.hero | 0, kart: m.d.kart || {} });
        link.send({ t: 'welcome', d: { id: pid } }); this.syncLobby(); this.onJoin && this.onJoin(pid);
        return;
      }
      if (pid < 0) return;
      if (m.t === 'pg') { link.send({ t: 'po', d: { c: m.d, h: this.now() } }); return; }
      if (m.t === 'me') { const p = this.players.find((x) => x.id === pid); if (p) { Object.assign(p, { name: String(m.d.name || p.name).slice(0, 14), hero: m.d.hero | 0, kart: m.d.kart || p.kart }); this.syncLobby(); } return; }
      if (m.r) for (const [id, l] of this.links) if (id !== pid) l.send({ t: m.t, d: m.d, f: pid });
      this._dispatch(m, pid);
    };
    link.onClose = () => {
      if (pid < 0) return; this.links.delete(pid); this.players = this.players.filter((p) => p.id !== pid);
      this.syncLobby(); this.onLeave && this.onLeave(pid);
    };
  },
  syncLobby() {
    if (this.isHost) for (const [, l] of this.links) l.send({ t: 'lobby', d: { players: this.players, lobby: this.lobby } });
    this.onLobby && this.onLobby();
  },

  async join(code, me) {
    this.leave(); code = code.toUpperCase().replace(/[^A-Z]/g, '');
    const link = await T.join(code);
    return new Promise((res, rej) => {
      const to = setTimeout(() => { link.close(); rej(new Error('The room did not answer. Try again.')); }, 8000);
      link.onData = (m) => {
        if (!m || typeof m.t !== 'string') return;
        if (m.t === 'welcome') { clearTimeout(to); this.link = link; this.id = m.d.id; this.isHost = false; this.online = true; this.code = code; this._bestRtt = 1e9; this._ping(); this._pt = setInterval(() => this._ping(), 2500); res(code); return; }
        if (m.t === 'deny') { clearTimeout(to); link.onClose = null; rej(new Error(m.d)); link.close(); link.destroy && link.destroy(); return; }
        if (m.t === 'po') { const now = performance.now() / 1000, rtt = now - m.d.c; this.rtt = rtt; if (rtt < this._bestRtt + 0.02) { this._bestRtt = Math.min(rtt, this._bestRtt); this.timeOff = m.d.h + rtt / 2 - now; } return; }
        if (m.t === 'lobby') { this.players = m.d.players; Object.assign(this.lobby, m.d.lobby); this.onLobby && this.onLobby(); return; }
        this._dispatch(m, m.f === undefined ? 0 : m.f);
      };
      link.onClose = () => { clearTimeout(to); const was = this.online; this._reset(); if (was) this.onLost && this.onLost(); else rej(new Error('Connection to the room failed.')); };
      link.send({ t: 'hello', d: { v: PROTO, ...me } });
    });
  },
  _ping() { this.link && this.link.send({ t: 'pg', d: performance.now() / 1000 }); },
  setMe(me) { const p = this.me(); if (p) Object.assign(p, me); if (this.isHost) this.syncLobby(); else if (this.link) this.link.send({ t: 'me', d: me }); this.onLobby && this.onLobby(); },

  // broadcast to every other player (clients' messages are relayed by the host)
  send(t, d) { if (!this.online) return; if (this.isHost) { for (const [, l] of this.links) l.send({ t, d, f: 0 }); } else this.link.send({ t, d, r: 1 }); },
  // ask the host to do something; the host handles its own requests directly
  toHost(t, d) { if (this.isHost) this._dispatch({ t, d }, 0); else if (this.link) this.link.send({ t, d }); },
  toPlayer(id, t, d) { if (id === this.id) this._dispatch({ t, d }, 0); else { const l = this.links.get(id); l && l.send({ t, d, f: 0 }); } },
  // host: tell everyone, including itself
  all(t, d) { this.send(t, d); this._dispatch({ t, d }, this.id); },

  _reset() { const me = this.me(); clearInterval(this._pt); this.links.clear(); this.link = null; this.room = null; this.online = false; this.isHost = true; this.id = 0; this.code = ''; this.timeOff = 0; this.players = me ? [{ ...me, id: 0 }] : []; this.lobby.state = 'lobby'; },
  leave() {
    if (this.room) { try { this.room.close(); } catch (e) { } }
    if (this.link) { const l = this.link; l.onClose = null; l.close(); l.destroy && l.destroy(); }
    for (const [, l] of this.links) { l.onClose = null; l.close(); }
    this._reset();
  },
};
