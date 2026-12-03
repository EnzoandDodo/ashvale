// Website platform for Ashvale on Cloudflare (worker/): online rooms and, when the site owner has
// set it up, Google sign-in, the shared map library and the ranked ladder.
// Provides the `WEB` object main.js expects; `user` has the same shape as the claude.ai `user`
// capability. Guests can still host and join rooms without signing in.
import { room } from './cfroom.js';

const api = path => new URL('api/' + path, document.baseURI);
const send = (path, method, data) => getJson(path, { method, headers: { 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) });
const wait = ms => new Promise(r => setTimeout(r, ms));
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
    maps: h.maps ? {
      async publish(map, code) { return send('maps', 'POST', { code }); }, // { id, replaced }
      async list(sort) { return (await getJson('maps?sort=' + (sort === 'plays' ? 'plays' : 'new'))).maps; },
      played: id => send('maps/' + encodeURIComponent(id) + '/play', 'POST').catch(() => {}),
      remove: id => send('maps/' + encodeURIComponent(id), 'DELETE'),
    } : null,
    ladder: h.ladder ? makeLadder() : null,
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

// Ratings are computed by the server; the browser only registers the match and reports the winner.
function makeLadder() {
  const statusMsg = st => st.state === 'done' ? { state: 'done', from: st.from, to: st.to, delta: st.delta }
    : st.state === 'void' ? { state: 'void', why: st.why || 'The ladder rejected this result.' } : null;
  return {
    ensure: () => getJson('ladder/me'),
    async top(n = 50) { return (await getJson('ladder/top?n=' + n)).rows; },
    createMatch: (sid, players, mapName, room) => send('ladder/match', 'POST', { sid, room, map: mapName, players: players.map(p => ({ uid: p.uid, team: p.team })) }),
    async settle(sid, myTeam, winnerTeam, onStatus) {
      const path = 'ladder/match/' + encodeURIComponent(sid);
      // The host registers the match when the game starts; allow a few seconds for that to land.
      let st = null;
      for (let i = 0; i < 10 && !st; i++) {
        try { st = await send(path + '/report', 'POST', { winner: winnerTeam, team: myTeam }); }
        catch (e) {
          if (e.code === 'http_404') { await wait(1000); continue; }
          onStatus({ state: 'void', why: 'The match record does not match this game.' }); return;
        }
      }
      if (!st) { onStatus({ state: 'void', why: 'The match record does not match this game.' }); return; }
      const end = Date.now() + 90000;
      while (!statusMsg(st)) {
        onStatus({ state: 'waiting' });
        if (Date.now() > end) { onStatus({ state: 'void', why: 'Not every player confirmed the result.' }); return; }
        await wait(2000);
        try { st = await getJson(path); } catch { /* keep waiting */ }
      }
      onStatus(statusMsg(st));
    },
  };
}
