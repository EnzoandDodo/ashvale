// Ranked ladder with ratings computed on the server.
//
// 1. When a ranked game starts, the host registers the match: the players' user ids and teams.
//    The server checks with the room (Durable Object) that every listed player is actually
//    connected to that room, and records everyone's current rating.
// 2. When the game ends, each player reports the winning team they saw.
// 3. Once every player has reported the same winner, the server computes Elo for everyone and
//    applies it in one transaction, exactly once. Browsers never write ratings.
//
// Limits that remain: players who all collude can agree on a fake result, and a player who
// leaves before the end (and never reports) voids the match instead of losing it.
import { ensureSchema, json, fail, body, USER_ID } from './db.js';
import { currentUser } from './auth.js';

const START = 1200, K = 32, MAX_DELTA = 48;
const MATCH_ID = /^[a-z0-9]{4,16}$/;
const ROOM_CODE = /^[a-z0-9]{4,6}$/;
const EXPIRE_MS = 3 * 3600000; // unsettled matches older than this are void

// Rating change for each player: team-average Elo, at least ±1 and at most ±48 per match.
export function eloDeltas(players, winner) {
  const avg = list => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
  const out = {};
  for (const p of players) {
    const mine = avg(players.filter(q => q.team === p.team).map(q => q.rating));
    const opp = avg(players.filter(q => q.team !== p.team).map(q => q.rating));
    const won = p.team === winner, exp = 1 / (1 + Math.pow(10, (opp - mine) / 400));
    let d = Math.round(K * ((won ? 1 : 0) - exp));
    d = won ? Math.min(MAX_DELTA, Math.max(1, d)) : Math.max(-MAX_DELTA, Math.min(-1, d));
    out[p.uid] = { from: p.rating, to: p.rating + d, delta: d };
  }
  return out;
}

async function roomMembers(env, code) {
  const stub = env.ROOMS.get(env.ROOMS.idFromName('ashvale-' + code));
  const r = await stub.fetch('https://room/members');
  return r.ok ? (await r.json()).by : [];
}

function statusFor(match, uid, now = Date.now()) {
  if (match.state === 'done') {
    const res = JSON.parse(match.results || '{}')[uid];
    return { state: 'done', winner: match.winner, ...(res || {}) };
  }
  if (match.state === 'void') return { state: 'void', why: match.results || 'The ladder rejected this result.' };
  if (now - match.created_at > EXPIRE_MS) return { state: 'void', why: 'Not every player confirmed the result.' };
  return { state: 'waiting' };
}

export async function handleLadder(req, env, url) {
  await ensureSchema(env.DB);
  const p = url.pathname;

  if (p === '/api/ladder/top' && req.method === 'GET') {
    const n = Math.max(1, Math.min(100, +url.searchParams.get('n') || 50));
    const { results } = await env.DB.prepare(
      `SELECT l.user_id AS uid, u.name, l.rating, l.wins, l.games FROM ladder l JOIN users u ON u.id = l.user_id
       WHERE l.games > 0 ORDER BY l.rating DESC, l.wins DESC LIMIT ?`).bind(n).all();
    return json({ rows: results });
  }

  const user = await currentUser(req, env);
  if (!user) return fail(401, 'sign in first');

  if (p === '/api/ladder/me' && req.method === 'GET') {
    const row = await env.DB.prepare('SELECT rating, games, wins FROM ladder WHERE user_id = ?').bind(user.id).first();
    return json({ uid: user.id, name: user.name, rating: row ? row.rating : START, games: row ? row.games : 0, wins: row ? row.wins : 0 });
  }

  if (p === '/api/ladder/match' && req.method === 'POST') {
    const b = await body(req);
    if (!b || !MATCH_ID.test(b.sid || '') || !ROOM_CODE.test(b.room || '') || !Array.isArray(b.players)) return fail(400, 'bad request');
    const players = b.players.slice(0, 4).map(x => ({ uid: String(x && x.uid || ''), team: x && x.team | 0 }));
    const uids = players.map(x => x.uid);
    if (players.length < 2 || players.length !== b.players.length) return fail(400, 'need 2 to 4 players');
    if (!players.every(x => USER_ID.test(x.uid) && x.team >= 1 && x.team <= 4)) return fail(400, 'every player must be signed in');
    if (new Set(uids).size !== uids.length) return fail(400, 'duplicate players');
    if (new Set(players.map(x => x.team)).size < 2) return fail(400, 'need two teams');
    if (!uids.includes(user.id)) return fail(403, 'the host must play in the match');
    const here = new Set(await roomMembers(env, b.room));
    if (!uids.every(u => here.has(u))) return fail(403, 'every player must be in the room');
    const now = Date.now();
    const ph = uids.map(() => '?').join(',');
    await env.DB.batch(uids.map(u => env.DB.prepare('INSERT OR IGNORE INTO ladder (user_id, rating, games, wins, updated_at) VALUES (?, ?, 0, 0, ?)').bind(u, START, now)));
    const { results } = await env.DB.prepare(`SELECT user_id, rating FROM ladder WHERE user_id IN (${ph})`).bind(...uids).all();
    const rating = Object.fromEntries(results.map(r => [r.user_id, r.rating]));
    const rec = players.map(x => ({ ...x, rating: rating[x.uid] ?? START }));
    const map = String(b.map || '').replace(/[\u0000-\u001f]/g, '').slice(0, 32);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO matches (id, host, map, players, state, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(b.sid, user.id, map, JSON.stringify(rec), 'open', now).run();
    if (!r.meta.changes) return fail(409, 'match already exists');
    return json({ ok: true });
  }

  const m = p.match(/^\/api\/ladder\/match\/([^/]+)(\/report)?$/);
  if (m && MATCH_ID.test(m[1])) {
    const id = m[1];
    const match = await env.DB.prepare('SELECT * FROM matches WHERE id = ?').bind(id).first();
    if (!match) return fail(404, 'no such match');
    const players = JSON.parse(match.players);
    const me = players.find(x => x.uid === user.id);
    if (!me) return fail(403, 'not in this match');

    if (!m[2] && req.method === 'GET') return json(statusFor(match, user.id));

    if (m[2] && req.method === 'POST') {
      const b = await body(req);
      const winner = b && b.winner | 0;
      if (!(winner >= 1 && winner <= 4)) return fail(400, 'bad winner');
      if (b.team !== undefined && (b.team | 0) !== me.team) return fail(409, 'The match record does not match this game.');
      const st = statusFor(match, user.id);
      if (st.state !== 'waiting') return json(st);
      const now = Date.now();
      await env.DB.prepare('INSERT OR IGNORE INTO reports (match_id, user_id, winner, at) VALUES (?, ?, ?, ?)').bind(id, user.id, winner, now).run();
      const { results: reps } = await env.DB.prepare('SELECT user_id, winner FROM reports WHERE match_id = ?').bind(id).all();
      if (reps.length < players.length) return json({ state: 'waiting' });

      const agreed = reps.every(r => r.winner === reps[0].winner) && players.some(x => x.team === reps[0].winner);
      if (!agreed) {
        await env.DB.prepare("UPDATE matches SET state = 'void', results = ? WHERE id = ? AND state = 'open'").bind('Players reported different results.', id).run();
      } else {
        const w = reps[0].winner, deltas = eloDeltas(players, w);
        const open = "EXISTS (SELECT 1 FROM matches WHERE id = ? AND state = 'open')";
        // One transaction: rating updates apply only while the match is still open, then it closes.
        await env.DB.batch([
          ...players.map(x => env.DB.prepare(`UPDATE ladder SET rating = rating + ?, games = games + 1, wins = wins + ?, updated_at = ? WHERE user_id = ? AND ${open}`)
            .bind(deltas[x.uid].delta, x.team === w ? 1 : 0, now, x.uid, id)),
          env.DB.prepare("UPDATE matches SET state = 'done', winner = ?, results = ? WHERE id = ? AND state = 'open'").bind(w, JSON.stringify(deltas), id),
        ]);
      }
      const fresh = await env.DB.prepare('SELECT * FROM matches WHERE id = ?').bind(id).first();
      return json(statusFor(fresh, user.id));
    }
  }
  return fail(404, 'not found');
}
