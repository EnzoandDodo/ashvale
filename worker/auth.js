// Google sign-in for the website edition, with users and sessions kept in D1.
//
// Flow: /api/auth/login sends the browser to Google; Google sends it back to /api/auth/callback
// with a one-time code, which the Worker exchanges (using the client secret) for the user's
// Google id and profile. The Worker then stores a session and sets an HttpOnly cookie.
// Only the "openid profile" scopes are requested, so no email address is collected or stored.
//
// Needs two Worker secrets: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see README).

const SESSION_COOKIE = 'ashvale_session';
const STATE_COOKIE = 'ashvale_oauth';
const SESSION_DAYS = 30;
const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';

export const authConfigured = env => !!(env.DB && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

// ---------- database ----------
let schemaReady = false;
export async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL, last_login INTEGER NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)'),
  ]);
  schemaReady = true;
}

// ---------- helpers ----------
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function cookies(req) {
  const out = {};
  for (const part of (req.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
const cookie = (name, value, path, maxAge) => `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
const redirect = (to, setCookies = []) => {
  const h = new Headers({ Location: to, 'Cache-Control': 'no-store' });
  for (const c of setCookies) h.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers: h });
};
const json = (obj, init = {}) => Response.json(obj, { ...init, headers: { 'Cache-Control': 'no-store', ...(init.headers || {}) } });
// Stable, opaque user id derived from the Google account id (the raw Google id is not stored).
export const userIdFor = async sub => 'u' + (await sha256hex('google:' + sub)).slice(0, 20);
const cleanName = s => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Player';
const cleanAvatar = s => /^https:\/\/[^\s"'<>]{1,490}$/.test(s || '') ? s : '';

// Reads the claims of an id_token that came straight from Google's token endpoint over HTTPS
// (so its signature does not need checking), and checks it is meant for this app and not expired.
export function readIdToken(idToken, clientId, now = Date.now()) {
  try {
    const part = String(idToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(part + '='.repeat((4 - part.length % 4) % 4));
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    const issOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    if (!issOk || claims.aud !== clientId || !(claims.exp * 1000 > now) || typeof claims.sub !== 'string' || !claims.sub) return null;
    return { sub: claims.sub, name: claims.name, picture: claims.picture };
  } catch { return null; }
}

// ---------- sessions ----------
// Returns the signed-in user ({ id, name, avatar }) for this request, or null.
export async function currentUser(req, env) {
  if (!authConfigured(env)) return null;
  const token = cookies(req)[SESSION_COOKIE];
  if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  await ensureSchema(env.DB);
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.avatar FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`).bind(await sha256hex(token), Date.now()).first();
  return row ? { id: row.id, name: row.name, avatar: row.avatar } : null;
}

// ---------- routes ----------
export async function handleAuth(req, env, url) {
  const path = url.pathname;
  if (path === '/api/auth/me') {
    const u = await currentUser(req, env);
    return json({ user: u ? { id: u.id, name: u.name, avatarUrl: u.avatar } : null });
  }
  if (!authConfigured(env)) return json({ error: 'sign-in is not set up' }, { status: 503 });
  await ensureSchema(env.DB);
  const callback = url.origin + '/api/auth/callback';

  if (path === '/api/auth/login') {
    const state = randomToken(16);
    const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: callback, response_type: 'code',
      scope: 'openid profile', state, prompt: 'select_account' });
    return redirect(`${GOOGLE_AUTH}?${q}`, [cookie(STATE_COOKIE, state, '/api/auth', 600)]);
  }

  if (path === '/api/auth/callback') {
    const clearState = cookie(STATE_COOKIE, '', '/api/auth', 0);
    const state = url.searchParams.get('state'), code = url.searchParams.get('code');
    if (!state || !code || cookies(req)[STATE_COOKIE] !== state) return redirect('/?signin=failed', [clearState]);
    const r = await fetch(GOOGLE_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: callback, grant_type: 'authorization_code' }),
    });
    const tok = r.ok ? await r.json().catch(() => null) : null;
    const g = tok && readIdToken(tok.id_token, env.GOOGLE_CLIENT_ID);
    if (!g) return redirect('/?signin=failed', [clearState]);

    const now = Date.now(), id = await userIdFor(g.sub), session = randomToken();
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO users (id, name, avatar, created_at, last_login) VALUES (?1, ?2, ?3, ?4, ?4)
        ON CONFLICT(id) DO UPDATE SET name = ?2, avatar = ?3, last_login = ?4`).bind(id, cleanName(g.name), cleanAvatar(g.picture), now),
      env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .bind(await sha256hex(session), id, now + SESSION_DAYS * 86400000),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    ]);
    return redirect('/', [clearState, cookie(SESSION_COOKIE, session, '/', SESSION_DAYS * 86400)]);
  }

  if (path === '/api/auth/logout') {
    if (req.method !== 'POST') return json({ error: 'use POST' }, { status: 405 });
    if (req.headers.get('Origin') !== url.origin) return json({ error: 'bad origin' }, { status: 403 });
    const token = cookies(req)[SESSION_COOKIE];
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256hex(token)).run();
    return json({ ok: true }, { headers: { 'Set-Cookie': cookie(SESSION_COOKIE, '', '/', 0) } });
  }

  return json({ error: 'not found' }, { status: 404 });
}

// Public profiles (name and picture) for a list of user ids, as used by the lobby.
export async function handleUsers(req, env, url) {
  const ids = [...new Set((url.searchParams.get('ids') || '').split(','))].filter(id => /^u[0-9a-f]{20}$/.test(id)).slice(0, 20);
  if (!authConfigured(env) || !ids.length) return json({ users: {} });
  await ensureSchema(env.DB);
  const { results } = await env.DB.prepare(`SELECT id, name, avatar FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  const users = {};
  for (const r of results) users[r.id] = { id: r.id, name: r.name, avatarUrl: r.avatar };
  return json({ users });
}
