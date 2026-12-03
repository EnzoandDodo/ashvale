// Online rooms for the website edition hosted on Cloudflare (see worker/index.js).
// `room.join(name)` returns an object with the same shape as the claude.ai `room` capability,
// so net.js works unchanged: emit/on, presence/peers/onPeers, leave.
// Messages travel through the room's Durable Object over one WebSocket per player.

const PING_MS = 10000, HELLO_MS = 8000;
const err = (code, msg) => Object.assign(new Error(msg || code), { code });
const apiUrl = path => new URL('api/' + path, document.baseURI);

// One guest id per browser tab, so a reloaded tab gets its lobby slot back.
function guestId() {
  try {
    let id = sessionStorage.getItem('ashvale-guest');
    if (!/^g[a-z0-9]{8,20}$/.test(id || '')) { id = 'g' + Math.random().toString(36).slice(2, 12).padEnd(10, '0'); sessionStorage.setItem('ashvale-guest', id); }
    return id;
  } catch { return null; }
}

// True when this site is served by the Ashvale Worker (rooms available), false on plain static hosting.
export async function available() {
  try {
    const r = await fetch(apiUrl('health'), { cache: 'no-store' });
    if (!r.ok) return false;
    const j = await r.json();
    return !!(j && j.rooms);
  } catch { return false; }
}

export const room = {
  async join(name) {
    const r = new WsRoom(name);
    await r.start();
    return r;
  },
};

class WsRoom {
  constructor(name) {
    this.name = name; this.by = guestId(); this.peer = null; this.pres = {}; this.recs = new Map();
    this.topicL = new Map(); this.peerL = new Set(); this.connL = new Set(); this.snap = Object.freeze([]); this.closed = false;
  }

  start() {
    const u = apiUrl('room/' + encodeURIComponent(this.name));
    u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
    if (this.by) u.searchParams.set('by', this.by);
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(u); } catch { reject(err('unavailable', 'could not connect')); return; }
      this.ws = ws;
      const timer = setTimeout(() => { reject(err('timeout', 'the room did not answer')); try { ws.close(); } catch {} }, HELLO_MS);
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.op === 'hello' && !this.peer) {
          clearTimeout(timer);
          this.peer = m.you; this.by = m.by || this.by;
          for (const p of m.peers || []) this.recs.set(p.peer, { by: p.by, presence: Object.freeze(p.p || {}), updatedAt: Date.now() });
          this.rebuild(this.peers().map(p => p.peer), [], []);
          this.pinger = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, PING_MS);
          addEventListener('pagehide', this.onHide = () => this.leave());
          resolve();
          return;
        }
        this.onMsg(m);
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (!this.peer) { reject(err('unavailable', 'could not connect')); return; }
        if (!this.closed) { this.closed = true; this.cleanup(); for (const f of this.connL) setTimeout(() => f(false)); }
      };
    });
  }

  onMsg(m) {
    if (m === 'pong') return;
    switch (m.op) {
      case 'msg': this.deliver(m.t, m.d, m.peer, m.by, false); break;
      case 'join':
        this.recs.set(m.peer, { by: m.by, presence: Object.freeze(m.p || {}), updatedAt: Date.now() });
        this.rebuild([m.peer], [], []); break;
      case 'pres': {
        const isNew = !this.recs.has(m.peer);
        this.recs.set(m.peer, { by: m.by, presence: Object.freeze(m.p || {}), updatedAt: Date.now() });
        this.rebuild(isNew ? [m.peer] : [], [], isNew ? [] : [m.peer]); break;
      }
      case 'left': {
        const old = this.peerObj(m.peer); if (!old) break;
        this.recs.delete(m.peer);
        this.rebuild([], [old], []); break;
      }
      case 'error': console.warn('room:', m.code); break;
    }
  }

  // ---- room API (same as claude.ai) ----
  emit(topic, data) {
    if (this.closed) return Promise.reject(err('invalid_argument', 'left the room'));
    const msg = JSON.stringify({ op: 'emit', t: topic, d: data ?? null });
    if (msg.length > 60000) return Promise.reject(err('invalid_argument', 'message too big'));
    // Snapshots are replaced 10 times a second, so drop one rather than queue it on a slow connection.
    if (!(topic === 'snap' && this.ws.bufferedAmount > 262144)) this.ws.send(msg);
    this.deliver(topic, data, this.peer, this.by, true);
    return Promise.resolve();
  }
  on(topic, fn) {
    if (!this.topicL.has(topic)) this.topicL.set(topic, new Set());
    this.topicL.get(topic).add(fn);
    return () => this.topicL.get(topic).delete(fn);
  }
  presence(patch) {
    for (const [k, v] of Object.entries(patch || {})) { if (v === null) delete this.pres[k]; else this.pres[k] = v; }
    this.pres = JSON.parse(JSON.stringify(this.pres));
    if (!this.closed && this.ws.readyState === 1) this.ws.send(JSON.stringify({ op: 'pres', p: this.pres }));
    this.rebuild([], [], [this.peer]);
    return Promise.resolve();
  }
  peers() { return this.snap; }
  onPeers(fn) {
    this.peerL.add(fn);
    setTimeout(() => fn({ peers: this.snap, joined: this.snap, left: [], updated: [] }));
    return () => this.peerL.delete(fn);
  }
  connected() { return !this.closed; }
  onConnection(fn) { this.connL.add(fn); setTimeout(() => fn(!this.closed)); return () => this.connL.delete(fn); }
  async leave() {
    if (this.closed) return;
    this.closed = true; this.cleanup();
    try { this.ws.close(1000, 'leave'); } catch {}
  }

  // ---- internals ----
  cleanup() { clearInterval(this.pinger); if (this.onHide) removeEventListener('pagehide', this.onHide); }
  deliver(topic, data, peer, by, mine) {
    const s = this.topicL.get(topic); if (!s) return;
    const msg = { topic, data, peer, by: by || null, isMe: !!mine, sameTab: !!mine, kind: 'viewer', guest: true };
    for (const f of s) try { f(msg); } catch (e) { console.error(e); }
  }
  peerObj(id) {
    if (id === this.peer) return Object.freeze({ peer: id, by: this.by, isMe: true, sameTab: true, kind: 'viewer', guest: true, presence: Object.freeze({ ...this.pres }), updatedAt: Date.now() });
    const r = this.recs.get(id); if (!r) return null;
    return Object.freeze({ peer: id, by: r.by || null, isMe: false, sameTab: false, kind: 'viewer', guest: true, presence: r.presence, updatedAt: r.updatedAt });
  }
  rebuild(joined, left, updated) {
    const list = [this.peerObj(this.peer)];
    for (const id of this.recs.keys()) list.push(this.peerObj(id));
    this.snap = Object.freeze(list);
    if (!joined.length && !left.length && !updated.length) return;
    const by = id => list.find(p => p.peer === id);
    const ch = { peers: this.snap, joined: joined.map(by).filter(Boolean), left, updated: updated.map(by).filter(Boolean) };
    for (const f of this.peerL) setTimeout(() => f(ch));
  }
}
