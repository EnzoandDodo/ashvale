// Website platform for Ashvale on Cloudflare (worker/): online rooms and, when the site owner has
// set it up, Google sign-in. Provides the `WEB` object main.js expects; `user` has the same shape
// as the claude.ai `user` capability. Guests can still host and join rooms without signing in.
import { room } from './cfroom.js';

const api = path => new URL('api/' + path, document.baseURI);
const getJson = async (path, init) => { const r = await fetch(api(path), { cache: 'no-store', credentials: 'same-origin', ...init }); if (!r.ok) throw Object.assign(new Error(r.statusText), { code: 'http_' + r.status }); return r.json(); };

// Returns null on plain static hosting (no Worker), else { room, web }.
export async function connect() {
  let h; try { h = await getJson('health'); } catch { return null; }
  if (!h || !h.rooms) return null;
  if (!h.auth) return { room, web: { configured: false } };

  let current = null;
  const listeners = new Set();
  const profiles = new Map();
  const refresh = async () => {
    try { current = (await getJson('auth/me')).user; } catch { current = null; }
    if (current) profiles.set(current.id, current);
    for (const f of listeners) f(current);
  };

  const web = {
    configured: true,
    room,
    get signedIn() { return !!current; },
    // Sign-in leaves the page for Google and comes back to the site.
    signIn() { location.href = api('auth/login').href; return new Promise(() => {}); },
    async signOut() {
      await fetch(api('auth/logout'), { method: 'POST', credentials: 'same-origin' }).catch(() => {});
      current = null; for (const f of listeners) f(null);
    },
    onAuth(cb) { listeners.add(cb); refresh(); return () => listeners.delete(cb); },
    onIssue() { return () => {}; },
    user: {
      async me() { return { id: current ? current.id : null, name: current ? current.name : '', avatarUrl: current ? current.avatarUrl : '', color: '#888', email: null, isOwner: false, canEdit: false }; },
      async id() { return current ? current.id : null; },
      async profiles(ids) {
        const want = [...new Set([].concat(ids))].filter(id => /^u[0-9a-f]{20}$/.test(id) && !profiles.has(id));
        if (want.length) { try { const { users } = await getJson('users?ids=' + want.slice(0, 20).join(',')); for (const id of want) profiles.set(id, users[id] || null); } catch {} }
        const out = {};
        for (const id of [].concat(ids)) {
          const p = profiles.get(id);
          out[id] = { id, name: p ? p.name : '', avatarUrl: p ? p.avatarUrl : '', color: '#888', email: null, isMe: !!(current && id === current.id), guest: !p, roles: null };
        }
        return out;
      },
    },
  };
  return { room, web };
}
