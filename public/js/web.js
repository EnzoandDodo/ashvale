// Website platform for Ashvale: Google sign-in (Firebase Auth), WebRTC mesh rooms with
// Firestore signaling, a shared map library and a ranked ladder.
// The room object mirrors the claude.ai `room` API the game already uses, so net.js is unchanged.
const FB = 'https://www.gstatic.com/firebasejs/13.3.0/';
const rnd = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const STALE_MS = 45000, HB_MS = 15000;

export async function initWeb() {
  let cfg = null, ice = null;
  try { const m = await import('../firebase-config.js'); cfg = m.firebaseConfig; ice = m.iceServers; } catch { /* not configured */ }
  if (!cfg || !cfg.apiKey || /YOUR_/.test(cfg.apiKey)) return { configured: false };
  const [{ initializeApp }, A, F] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const app = initializeApp(cfg), auth = A.getAuth(app), db = F.getFirestore(app);
  const ctx = { F, db, ice: Array.isArray(ice) ? ice : [{ urls: 'stun:stun.l.google.com:19302' }], uid: () => auth.currentUser && auth.currentUser.uid, issues: new Set() };
  const provider = new A.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
  A.getRedirectResult(auth).catch(() => {});
  const profileCache = new Map();
  const web = {
    configured: true, ctx,
    get signedIn() { return !!auth.currentUser; },
    async signIn() {
      try { await A.signInWithPopup(auth, provider); }
      catch (e) {
        if (e && /popup-blocked|operation-not-supported|popup-closed-by-user|cancelled-popup/.test(e.code || '')) { if (!/closed-by-user|cancelled/.test(e.code)) await A.signInWithRedirect(auth, provider); }
        else throw e;
      }
    },
    signOut: () => A.signOut(auth),
    onAuth(cb) {
      return A.onAuthStateChanged(auth, async u => {
        if (u) {
          const name = (u.displayName || 'Player').slice(0, 60);
          F.setDoc(F.doc(db, 'users', u.uid), { name, photo: (u.photoURL || '').slice(0, 500), updatedAt: Date.now() }).catch(() => {});
          profileCache.set(u.uid, { name, photo: u.photoURL || '' });
        }
        cb(u);
      });
    },
    // Same shape as the claude.ai `user` capability.
    user: {
      async me() { const u = auth.currentUser; return { id: u ? u.uid : null, name: u ? (u.displayName || '') : '', avatarUrl: u ? (u.photoURL || '') : '', color: '#888', email: null, isOwner: false, canEdit: false }; },
      async id() { return auth.currentUser ? auth.currentUser.uid : null; },
      async profiles(ids) {
        const out = {}, me = auth.currentUser && auth.currentUser.uid;
        await Promise.all([...new Set([].concat(ids))].map(async id => {
          if (!profileCache.has(id)) { try { const s = await F.getDoc(F.doc(db, 'users', id)); profileCache.set(id, s.exists() ? s.data() : null); } catch { profileCache.set(id, null); } }
          const d = profileCache.get(id);
          out[id] = { id, name: d ? String(d.name || '') : '', avatarUrl: d && /^https:/.test(d.photo || '') ? d.photo : '', color: '#888', email: null, isMe: id === me, guest: false, roles: null };
        }));
        return out;
      },
    },
    // Same shape as the claude.ai `room` capability (join returns a room).
    room: { async join(name) { if (!auth.currentUser) throw Object.assign(new Error('sign in first'), { code: 'not_permitted' }); const r = new MeshRoom(ctx, name); await r.start(); return r; } },
    onIssue(fn) { ctx.issues.add(fn); return () => ctx.issues.delete(fn); },
    maps: {
      async publish(map, code) {
        const u = auth.currentUser;
        const ref = await F.addDoc(F.collection(db, 'maps'), { name: map.name, code, size: map.w, starts: map.starts.length, camps: (map.camps || []).length,
          author: u.uid, authorName: (u.displayName || 'Player').slice(0, 40), createdAt: Date.now(), plays: 0 });
        return ref.id;
      },
      async list(sort) {
        const q = F.query(F.collection(db, 'maps'), F.orderBy(sort === 'plays' ? 'plays' : 'createdAt', 'desc'), F.limit(60));
        return (await F.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
      },
      played: id => F.updateDoc(F.doc(db, 'maps', id), { plays: F.increment(1) }).catch(() => {}),
      remove: id => F.deleteDoc(F.doc(db, 'maps', id)),
    },
    ladder: makeLadder(F, db, auth),
  };
  return web;
}

// ---------- ranked ladder ----------
// A result counts only when every player in the match reports the same winning team.
// Firestore rules enforce that, plus bounded rating changes and one result per match.
function makeLadder(F, db, auth) {
  const me = () => auth.currentUser;
  const ref = uid => F.doc(db, 'ladder', uid);
  return {
    async ensure() {
      const u = me(); if (!u) return null;
      const s = await F.getDoc(ref(u.uid)); if (s.exists()) return s.data();
      const d = { name: (u.displayName || 'Player').slice(0, 40), rating: 1200, games: 0, wins: 0, lastMatch: '', lastAt: 0, updatedAt: Date.now() };
      await F.setDoc(ref(u.uid), d); return d;
    },
    async top(n = 50) { return (await F.getDocs(F.query(F.collection(db, 'ladder'), F.orderBy('rating', 'desc'), F.limit(n)))).docs.map(d => ({ uid: d.id, ...d.data() })); },
    async ratings(uids) { const out = {}; await Promise.all(uids.map(async id => { try { const s = await F.getDoc(ref(id)); out[id] = s.exists() ? s.data().rating : 1200; } catch { out[id] = 1200; } })); return out; },
    async createMatch(sid, players, mapName) {
      const uids = players.map(p => p.uid), team = {}, ratings = await this.ratings(uids);
      for (const p of players) team[p.uid] = p.team;
      await F.setDoc(F.doc(db, 'matches', sid), { host: me().uid, uids, team, ratings, ranked: true, createdAt: Date.now(), map: String(mapName || '').slice(0, 32) });
    },
    // Report what this player saw, wait for everyone's report, then apply this player's own rating change.
    async settle(sid, myTeam, winnerTeam, onStatus) {
      const u = me(); if (!u) return;
      let m = null;
      for (let i = 0; i < 10 && !m; i++) { const s = await F.getDoc(F.doc(db, 'matches', sid)); if (s.exists()) m = s.data(); else await new Promise(r => setTimeout(r, 1000)); }
      if (!m || !m.uids.includes(u.uid) || m.team[u.uid] !== myTeam) { onStatus({ state: 'void', why: 'The match record does not match this game.' }); return; }
      await F.setDoc(F.doc(db, 'matches', sid, 'reports', u.uid), { winner: winnerTeam, at: Date.now() });
      onStatus({ state: 'waiting' });
      return new Promise(resolve => {
        const timer = setTimeout(() => { unsub(); onStatus({ state: 'void', why: 'Not every player confirmed the result.' }); resolve(); }, 90000);
        const unsub = F.onSnapshot(F.collection(db, 'matches', sid, 'reports'), async snap => {
          const reps = {}; snap.docs.forEach(d => { reps[d.id] = d.data().winner; });
          if (!m.uids.every(id => id in reps)) return;
          clearTimeout(timer); unsub();
          if (!m.uids.every(id => reps[id] === winnerTeam)) { onStatus({ state: 'void', why: 'Players reported different results.' }); return resolve(); }
          try {
            const cur = await this.ensure(); if (cur.lastMatch === sid) return resolve();
            const avg = list => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
            const mine = avg(m.uids.filter(id => m.team[id] === myTeam).map(id => m.ratings[id] || 1200));
            const opp = avg(m.uids.filter(id => m.team[id] !== myTeam).map(id => m.ratings[id] || 1200));
            const won = myTeam === winnerTeam, exp = 1 / (1 + Math.pow(10, (opp - mine) / 400));
            let delta = Math.round(32 * ((won ? 1 : 0) - exp)); delta = won ? Math.min(48, Math.max(1, delta)) : Math.max(-48, Math.min(-1, delta));
            const next = { name: (u.displayName || 'Player').slice(0, 40), rating: cur.rating + delta, games: cur.games + 1, wins: cur.wins + (won ? 1 : 0), lastMatch: sid, lastAt: m.createdAt, updatedAt: Date.now() };
            await F.setDoc(ref(u.uid), next);
            onStatus({ state: 'done', from: cur.rating, to: next.rating, delta });
          } catch (e) { onStatus({ state: 'void', why: 'The ladder rejected this result.' }); }
          resolve();
        }, () => { clearTimeout(timer); onStatus({ state: 'void', why: 'Could not read the reports.' }); resolve(); });
      });
    },
  };
}

// ---------- WebRTC mesh room ----------
// Presence and WebRTC signaling go through Firestore; game messages go peer-to-peer over two
// data channels: 'rel' (ordered, reliable) and 'fast' (unordered, no retransmits) for snapshots.
class MeshRoom {
  constructor(ctx, name) {
    this.ctx = ctx; this.name = name; this.peer = 'p' + rnd(); this.uid = ctx.uid();
    this.pres = {}; this.recs = new Map(); this.conns = new Map(); this.early = new Map();
    this.topicL = new Map(); this.peerL = new Set(); this.connL = new Set(); this.snap = Object.freeze([]); this.closed = false; this.writeT = 0;
  }
  async start() {
    const { F, db } = this.ctx;
    this.pcol = F.collection(db, 'rooms', this.name, 'peers'); this.scol = F.collection(db, 'rooms', this.name, 'signals');
    this.myDoc = F.doc(this.pcol, this.peer);
    await F.setDoc(this.myDoc, { uid: this.uid, j: '{}', hb: Date.now() });
    this.rebuild([], [], []);
    this.unsubP = F.onSnapshot(this.pcol, s => this.onPresence(s), e => console.warn('presence', e));
    this.unsubS = F.onSnapshot(F.query(this.scol, F.where('to', '==', this.peer)), s => this.onSignals(s), e => console.warn('signals', e));
    this.hb = setInterval(() => this.writePres(), HB_MS);
    this.staleT = setInterval(() => this.checkStale(), 5000);
    addEventListener('pagehide', this.onHide = () => this.leave());
  }
  // --- room API ---
  emit(topic, data) {
    if (this.closed) return Promise.reject(Object.assign(new Error('left'), { code: 'invalid_argument' }));
    const msg = JSON.stringify({ t: topic, d: data ?? null });
    if (msg.length > 60000) return Promise.reject(Object.assign(new Error('too big'), { code: 'invalid_argument' }));
    for (const c of this.conns.values()) {
      const ch = topic === 'snap' ? c.fast : c.rel;
      if (c.open && ch && ch.readyState === 'open') { if (topic !== 'snap' || ch.bufferedAmount < 262144) try { ch.send(msg); } catch { /* dropped */ } }
      else if (topic !== 'snap') { c.q.push(msg); if (c.q.length > 400) c.q.shift(); }
    }
    this.deliver(topic, data, this.peer, this.uid, true);
    return Promise.resolve();
  }
  on(topic, fn) { if (!this.topicL.has(topic)) this.topicL.set(topic, new Set()); this.topicL.get(topic).add(fn); return () => this.topicL.get(topic).delete(fn); }
  presence(patch) {
    for (const [k, v] of Object.entries(patch || {})) { if (v === null) delete this.pres[k]; else this.pres[k] = v; }
    this.pres = JSON.parse(JSON.stringify(this.pres));
    this.rebuild([], [], [this.peer]);
    clearTimeout(this.writeT); this.writeT = setTimeout(() => this.writePres(), 120);
    return Promise.resolve();
  }
  peers() { return this.snap; }
  onPeers(fn) { this.peerL.add(fn); setTimeout(() => fn({ peers: this.snap, joined: this.snap, left: [], updated: [] })); return () => this.peerL.delete(fn); }
  connected() { return !this.closed; }
  onConnection(fn) { setTimeout(() => fn(!this.closed)); return () => {}; }
  async leave() {
    if (this.closed) return; this.closed = true;
    clearInterval(this.hb); clearInterval(this.staleT); clearTimeout(this.writeT); removeEventListener('pagehide', this.onHide);
    this.unsubP && this.unsubP(); this.unsubS && this.unsubS();
    for (const c of this.conns.values()) try { c.pc.close(); } catch {}
    this.conns.clear();
    await this.ctx.F.deleteDoc(this.myDoc).catch(() => {});
  }
  // --- internals ---
  writePres() { if (this.closed) return; const j = JSON.stringify(this.pres); this.ctx.F.setDoc(this.myDoc, { uid: this.uid, j: j.length < 7900 ? j : '{}', hb: Date.now() }).catch(e => console.warn('presence write', e)); }
  deliver(topic, data, peer, by, mine) {
    const s = this.topicL.get(topic); if (!s) return;
    const msg = { topic, data, peer, by, isMe: !!mine, sameTab: !!mine, kind: 'viewer', guest: false };
    for (const f of s) try { f(msg); } catch (e) { console.error(e); }
  }
  peerObj(id) {
    if (id === this.peer) return Object.freeze({ peer: id, by: this.uid, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze({ ...this.pres }), updatedAt: Date.now() });
    const r = this.recs.get(id);
    return Object.freeze({ peer: id, by: r.uid, isMe: r.uid === this.uid, sameTab: false, kind: 'viewer', guest: false, presence: Object.freeze(r.presence), updatedAt: r.updatedAt });
  }
  rebuild(joined, left, updated) {
    const list = [this.peerObj(this.peer)]; for (const id of this.recs.keys()) list.push(this.peerObj(id));
    this.snap = Object.freeze(list);
    const by = id => list.find(p => p.peer === id);
    const ch = { peers: this.snap, joined: joined.map(by).filter(Boolean), left, updated: updated.map(by).filter(Boolean) };
    if (!joined.length && !left.length && !updated.length) return;
    for (const f of this.peerL) setTimeout(() => f(ch));
  }
  onPresence(snap) {
    if (this.closed) return;
    const joined = [], left = [], updated = [], now = Date.now();
    for (const c of snap.docChanges()) {
      const id = c.doc.id; if (id === this.peer) continue;
      if (c.type === 'removed') { if (this.recs.has(id)) { left.push(this.leftObj(id)); this.dropPeer(id); } continue; }
      const d = c.doc.data(); let presence = {}; try { presence = JSON.parse(d.j || '{}'); } catch {}
      if (typeof d.uid !== 'string') continue;
      const known = this.recs.get(id);
      if (!known && Math.abs(now - (d.hb || 0)) > 60000) continue;   // abandoned doc from a closed tab
      this.recs.set(id, { uid: d.uid, presence: presence && typeof presence === 'object' ? presence : {}, updatedAt: now, seen: now });
      if (known) updated.push(id); else { joined.push(id); this.connect(id); const e = this.early.get(id); if (e) { this.early.delete(id); e.forEach(x => this.handleSignal(x)); } }
    }
    this.rebuild(joined, left, updated);
  }
  leftObj(id) { const r = this.recs.get(id); return Object.freeze({ peer: id, by: r.uid, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: Object.freeze(r.presence), updatedAt: r.updatedAt }); }
  dropPeer(id) { const c = this.conns.get(id); if (c) { clearTimeout(c.timer); try { c.pc.close(); } catch {} this.conns.delete(id); } this.recs.delete(id); }
  checkStale() {
    const now = Date.now(), left = [];
    for (const [id, r] of this.recs) if (now - r.seen > STALE_MS) { left.push(this.leftObj(id)); this.dropPeer(id); }
    if (left.length) this.rebuild([], left, []);
  }
  connLost(id) {
    // A closed data channel means the peer left or its network dropped; treat it as gone until it heartbeats again.
    if (!this.recs.has(id)) return;
    const o = this.leftObj(id); this.dropPeer(id); this.rebuild([], [o], []);
  }
  signal(to, t, d) {
    if (this.closed) return;
    this.ctx.F.addDoc(this.scol, { to, from: this.peer, fromUid: this.uid, t, d: JSON.stringify(d), at: Date.now() }).catch(e => console.warn('signal', e));
  }
  connect(id) {
    if (this.closed) return null;
    if (this.conns.has(id)) return this.conns.get(id);
    const pc = new RTCPeerConnection({ iceServers: this.ctx.ice });
    const c = { pc, rel: null, fast: null, q: [], open: false, remoteSet: false, pend: [] };
    this.conns.set(id, c);
    pc.onicecandidate = e => { if (e.candidate) this.signal(id, 'ice', e.candidate.toJSON()); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'failed' || s === 'closed') this.connLost(id);
      else if (s === 'disconnected') setTimeout(() => { if (pc.connectionState === 'disconnected') this.connLost(id); }, 5000);
    };
    pc.ondatachannel = e => this.setupChan(id, c, e.channel);
    if (this.peer < id) {
      this.setupChan(id, c, pc.createDataChannel('rel', { ordered: true }));
      this.setupChan(id, c, pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
      pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.signal(id, 'offer', pc.localDescription.toJSON())).catch(e => console.warn('offer', e));
    }
    c.timer = setTimeout(() => { if (!c.open && this.conns.get(id) === c) for (const f of this.ctx.issues) f({ kind: 'connect', peer: id }); }, 15000);
    return c;
  }
  setupChan(id, c, ch) {
    if (ch.label !== 'rel' && ch.label !== 'fast') return;
    c[ch.label] = ch;
    ch.onopen = () => {
      if (c.rel && c.rel.readyState === 'open' && !c.open) { c.open = true; clearTimeout(c.timer); for (const m of c.q) try { c.rel.send(m); } catch {} c.q = []; }
    };
    ch.onmessage = e => {
      const r = this.recs.get(id); if (!r || typeof e.data !== 'string' || e.data.length > 60000) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m.t !== 'string' || !/^[a-z][a-z0-9_.-]{0,47}$/.test(m.t)) return;
      this.deliver(m.t, m.d, id, r.uid, false);
    };
    ch.onclose = () => { if (ch.label === 'rel' && this.conns.get(id) === c) this.connLost(id); };
  }
  onSignals(snap) {
    for (const ch of snap.docChanges()) {
      if (ch.type !== 'added') continue;
      const d = ch.doc.data(); this.ctx.F.deleteDoc(ch.doc.ref).catch(() => {});
      if (typeof d.from !== 'string' || typeof d.d !== 'string') continue;
      if (!this.recs.has(d.from)) { const e = this.early.get(d.from) || []; e.push(d); this.early.set(d.from, e.slice(-60)); continue; }
      this.handleSignal(d);
    }
  }
  async handleSignal(d) {
    const r = this.recs.get(d.from); if (!r || r.uid !== d.fromUid) return;   // signals must come from the account that owns that presence
    let p; try { p = JSON.parse(d.d); } catch { return; }
    const c = this.conns.get(d.from) || this.connect(d.from); if (!c) return;
    try {
      if (d.t === 'offer') {
        await c.pc.setRemoteDescription(p); c.remoteSet = true;
        for (const ic of c.pend) await c.pc.addIceCandidate(ic).catch(() => {}); c.pend = [];
        await c.pc.setLocalDescription(await c.pc.createAnswer());
        this.signal(d.from, 'answer', c.pc.localDescription.toJSON());
      } else if (d.t === 'answer') {
        if (c.pc.signalingState !== 'have-local-offer') return;
        await c.pc.setRemoteDescription(p); c.remoteSet = true;
        for (const ic of c.pend) await c.pc.addIceCandidate(ic).catch(() => {}); c.pend = [];
      } else if (d.t === 'ice') {
        if (c.remoteSet) await c.pc.addIceCandidate(p).catch(() => {}); else c.pend.push(p);
      }
    } catch (e) { console.warn('signal handling', e); }
  }
}
