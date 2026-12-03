// Ashvale on Cloudflare: the static game (public/), online rooms (room.js), Google sign-in (auth.js),
// the map library (maps.js) and the ranked ladder (ladder.js).
import { Room, UID_HEADER } from './room.js';
import { authConfigured, currentUser, handleAuth, handleUsers } from './auth.js';
import { handleMaps } from './maps.js';
import { handleLadder } from './ladder.js';

export { Room };

const ROOM_NAME = /^ashvale-[a-z0-9]{1,6}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === '/api/health') return Response.json({ ok: true, rooms: true, auth: authConfigured(env), maps: authConfigured(env), ladder: authConfigured(env) }, { headers: { 'Cache-Control': 'no-store' } });
    if (p.startsWith('/api/auth/')) return handleAuth(req, env, url);
    if (p === '/api/users') return handleUsers(req, env, url);
    // The map library and ladder need sign-in (D1 and Google set up); otherwise they don't exist.
    if (p === '/api/maps' || p.startsWith('/api/maps/')) return authConfigured(env) ? handleMaps(req, env, url) : new Response('not set up', { status: 503 });
    if (p.startsWith('/api/ladder/')) return authConfigured(env) ? handleLadder(req, env, url) : new Response('not set up', { status: 503 });
    const m = p.match(/^\/api\/room\/([^/]+)$/);
    if (m) {
      const name = decodeURIComponent(m[1]);
      if (!ROOM_NAME.test(name)) return new Response('bad room name', { status: 400 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      // The room learns who a signed-in player is only from this header, set here from the session.
      const fwd = new Request(req);
      fwd.headers.delete(UID_HEADER);
      const user = await currentUser(req, env).catch(() => null);
      if (user) fwd.headers.set(UID_HEADER, user.id);
      return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch(fwd);
    }
    if (p.startsWith('/api/')) return new Response('not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
};
