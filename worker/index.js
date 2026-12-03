// Ashvale on Cloudflare: the static game (public/), online rooms (room.js) and Google sign-in (auth.js).
import { Room, UID_HEADER } from './room.js';
import { authConfigured, currentUser, handleAuth, handleUsers } from './auth.js';

export { Room };

const ROOM_NAME = /^ashvale-[a-z0-9]{1,6}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === '/api/health') return Response.json({ ok: true, rooms: true, auth: authConfigured(env) }, { headers: { 'Cache-Control': 'no-store' } });
    if (p.startsWith('/api/auth/')) return handleAuth(req, env, url);
    if (p === '/api/users') return handleUsers(req, env, url);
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
