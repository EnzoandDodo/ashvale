// D1 schema and small shared helpers. Tables are created on first use, so a fresh database
// (auto-created by `wrangler deploy`) needs no manual migration step.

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
    // Map library
    db.prepare(`CREATE TABLE IF NOT EXISTS maps (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL, size INTEGER NOT NULL,
      starts INTEGER NOT NULL, camps INTEGER NOT NULL, author TEXT NOT NULL,
      created_at INTEGER NOT NULL, plays INTEGER NOT NULL DEFAULT 0)`),
    db.prepare('CREATE INDEX IF NOT EXISTS maps_new ON maps(created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS maps_plays ON maps(plays DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS maps_author ON maps(author, created_at)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS map_plays (
      map_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (map_id, user_id))`),
    // Ranked ladder
    db.prepare(`CREATE TABLE IF NOT EXISTS ladder (
      user_id TEXT PRIMARY KEY, rating INTEGER NOT NULL DEFAULT 1200,
      games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS ladder_rating ON ladder(rating DESC)'),
    // players: JSON [{ uid, team, rating }]; results (after settling): JSON { uid: { from, to, delta } }
    db.prepare(`CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY, host TEXT NOT NULL, map TEXT NOT NULL, players TEXT NOT NULL,
      state TEXT NOT NULL, winner INTEGER, results TEXT, created_at INTEGER NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS reports (
      match_id TEXT NOT NULL, user_id TEXT NOT NULL, winner INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (match_id, user_id))`),
  ]);
  schemaReady = true;
}

export const USER_ID = /^u[0-9a-f]{20}$/;
export const json = (obj, init = {}) => Response.json(obj, { ...init, headers: { 'Cache-Control': 'no-store', ...(init.headers || {}) } });
export const fail = (status, error) => json({ error }, { status });
export async function body(req) { try { return await req.json(); } catch { return null; } }
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('');
