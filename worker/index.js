// Ashvale on Cloudflare: static game files (public/) plus online rooms.
// Each room is one Durable Object that relays messages between the players' browsers over WebSocket.
// The browser side is public/js/cfroom.js, which gives the game the same `room` API it uses on claude.ai.

const ROOM_NAME = /^ashvale-[a-z0-9]{1,6}$/;
const GUEST_ID = /^g[a-z0-9]{8,20}$/;
const MAX_PEERS = 12;          // players + spectators in one room
const MAX_MSG = 64 * 1024;     // bytes per message
const MAX_PRESENCE = 8 * 1024; // bytes of presence per peer
const RATE = 150;              // messages per peer per second; extra messages are dropped
const STALE_MS = 30000;        // a peer that has not pinged for this long is disconnected
const CHECK_MS = 10000;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true, rooms: true });
    const m = url.pathname.match(/^\/api\/room\/([^/]+)$/);
    if (m) {
      const name = decodeURIComponent(m[1]);
      if (!ROOM_NAME.test(name)) return new Response('bad room name', { status: 400 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch(req);
    }
    if (url.pathname.startsWith('/api/')) return new Response('not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
};

const rid = () => 'p' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    this.rate = new Map(); // peer -> { sec, n }, in memory only (reset if the object sleeps)
    // Browsers send "ping" every few seconds; Cloudflare answers "pong" without waking this object
    // and records the time, which the alarm uses to drop dead connections.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req) {
    const socks = this.ctx.getWebSockets();
    if (socks.length >= MAX_PEERS) return new Response('room full', { status: 429 });
    const by = new URL(req.url).searchParams.get('by');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const me = { peer: rid(), by: GUEST_ID.test(by || '') ? by : null, p: {}, at: Date.now() };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(me);
    server.send(JSON.stringify({ op: 'hello', you: me.peer, by: me.by, peers: this.list(server) }));
    this.broadcast({ op: 'join', peer: me.peer, by: me.by, p: me.p }, server);
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + CHECK_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  list(except) {
    return this.ctx.getWebSockets().filter(ws => ws !== except).map(ws => ws.deserializeAttachment()).filter(a => a && !a.left)
      .map(a => ({ peer: a.peer, by: a.by, p: a.p }));
  }

  broadcast(obj, except) {
    const s = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) if (ws !== except) try { ws.send(s); } catch { /* closing */ }
  }

  allow(peer) {
    const sec = Math.floor(Date.now() / 1000);
    let r = this.rate.get(peer);
    if (!r || r.sec !== sec) { r = { sec, n: 0 }; this.rate.set(peer, r); }
    return ++r.n <= RATE;
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;
    const me = ws.deserializeAttachment(); if (!me) return;
    if (!this.allow(me.peer)) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (m.op === 'emit' && typeof m.t === 'string' && m.t.length <= 32) {
      this.broadcast({ op: 'msg', t: m.t, d: m.d ?? null, peer: me.peer, by: me.by }, ws);
    } else if (m.op === 'pres' && m.p && typeof m.p === 'object' && !Array.isArray(m.p)) {
      if (JSON.stringify(m.p).length > MAX_PRESENCE) return;
      // Only one host per room code: a second peer cannot claim to be the host while the first is
      // still connected. After the host leaves, a player may take over (host migration).
      if (m.p.role === 'host' && me.p.role !== 'host') {
        const taken = this.ctx.getWebSockets().some(o => {
          if (o === ws) return false;
          const a = o.deserializeAttachment();
          return a && !a.left && a.p && a.p.role === 'host' && a.p.code === m.p.code;
        });
        if (taken) { ws.send(JSON.stringify({ op: 'error', code: 'host_taken' })); return; }
      }
      me.p = m.p;
      ws.serializeAttachment(me);
      this.broadcast({ op: 'pres', peer: me.peer, by: me.by, p: me.p }, ws);
    }
  }

  async webSocketClose(ws) { this.gone(ws); }
  async webSocketError(ws) { this.gone(ws); }

  gone(ws) {
    const me = ws.deserializeAttachment(); if (!me || me.left) return;
    me.left = true; ws.serializeAttachment(me);
    this.rate.delete(me.peer);
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    this.broadcast({ op: 'left', peer: me.peer }, ws);
  }

  async alarm() {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const me = ws.deserializeAttachment(); if (!me) continue;
      const last = Math.max(me.at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() || 0);
      if (now - last > STALE_MS) this.gone(ws);
    }
    if (this.ctx.getWebSockets().some(ws => !(ws.deserializeAttachment() || {}).left)) await this.ctx.storage.setAlarm(now + CHECK_MS);
  }
}
