// Shared map library: signed-in players publish maps from the editor; everyone can browse them.
// Map codes are decoded and re-encoded with the game's own code (public/js/data.js), so only
// valid maps are stored and the listed name, size and counts always match the map itself.
import { decodeMap, encodeMap, validateMap } from '../public/js/data.js';
import { ensureSchema, json, fail, body, newId } from './db.js';
import { currentUser } from './auth.js';

const MAX_CODE = 40000;          // characters; a full 64x64 map is well under this
const PUBLISH_PER_DAY = 20;      // per player
const LIST_LIMIT = 60;
const MAP_ID = /^[a-z0-9]{6,20}$/;

export async function handleMaps(req, env, url) {
  await ensureSchema(env.DB);
  const p = url.pathname;

  if (p === '/api/maps' && req.method === 'GET') {
    const order = url.searchParams.get('sort') === 'plays' ? 'm.plays DESC, m.created_at DESC' : 'm.created_at DESC';
    const { results } = await env.DB.prepare(
      `SELECT m.id, m.name, m.code, m.size, m.starts, m.camps, m.author, m.plays, m.created_at AS createdAt, u.name AS authorName
       FROM maps m LEFT JOIN users u ON u.id = m.author ORDER BY ${order} LIMIT ?`).bind(LIST_LIMIT).all();
    return json({ maps: results });
  }

  const user = await currentUser(req, env);
  if (!user) return fail(401, 'sign in first');

  if (p === '/api/maps' && req.method === 'POST') {
    const b = await body(req);
    const code = b && typeof b.code === 'string' && b.code.length <= MAX_CODE ? b.code : null;
    const map = code && decodeMap(code);
    if (!map || validateMap(map).length) return fail(400, 'invalid map');
    const now = Date.now();
    // Publishing again under a name you already used (letter case ignored) replaces your old map:
    // the newest one keeps its id and play count and gets the new code; any older copies of that name go.
    const { results: same } = await env.DB.prepare('SELECT id FROM maps WHERE author = ? AND lower(name) = lower(?) ORDER BY created_at DESC')
      .bind(user.id, map.name).all();
    if (same.length) {
      const [keep, ...old] = same.map(r => r.id);
      await env.DB.batch([
        env.DB.prepare('UPDATE maps SET name = ?, code = ?, size = ?, starts = ?, camps = ?, created_at = ? WHERE id = ? AND author = ?')
          .bind(map.name, encodeMap(map), map.w, map.starts.length, map.camps.length, now, keep, user.id),
        ...old.flatMap(id => [env.DB.prepare('DELETE FROM maps WHERE id = ? AND author = ?').bind(id, user.id), env.DB.prepare('DELETE FROM map_plays WHERE map_id = ?').bind(id)]),
      ]);
      return json({ id: keep, replaced: true });
    }
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM maps WHERE author = ? AND created_at > ?').bind(user.id, now - 86400000).first();
    if (recent.n >= PUBLISH_PER_DAY) return fail(429, 'too many maps today');
    const id = newId();
    await env.DB.prepare('INSERT INTO maps (id, name, code, size, starts, camps, author, created_at, plays) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)')
      .bind(id, map.name, encodeMap(map), map.w, map.starts.length, map.camps.length, user.id, now).run();
    return json({ id });
  }

  const m = p.match(/^\/api\/maps\/([^/]+)(\/play)?$/);
  if (m && MAP_ID.test(m[1])) {
    const id = m[1];
    if (m[2] && req.method === 'POST') {
      // Counts each signed-in player once per map.
      const r = await env.DB.prepare('INSERT OR IGNORE INTO map_plays (map_id, user_id) SELECT id, ? FROM maps WHERE id = ?').bind(user.id, id).run();
      if (r.meta.changes) await env.DB.prepare('UPDATE maps SET plays = plays + 1 WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    if (!m[2] && req.method === 'DELETE') {
      const r = await env.DB.prepare('DELETE FROM maps WHERE id = ? AND author = ?').bind(id, user.id).run();
      if (!r.meta.changes) return fail(404, 'no such map of yours');
      await env.DB.prepare('DELETE FROM map_plays WHERE map_id = ?').bind(id).run();
      return json({ ok: true });
    }
  }
  return fail(404, 'not found');
}
