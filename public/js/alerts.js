// Game announcements: a spoken line (browser speech), a banner at the top of the screen,
// a red edge flash for attacks, and the location remembered for "jump to last alert".
const LEVEL_SOUND = { danger: 'alarm', warn: 'alertWarn', good: 'alertGood', info: 'alertInfo' };

export class Alerts {
  // box: banner container; flash: element pulsed red on attacks; o: { tl, getLang, settings, play, onJump, svg }
  constructor(box, flash, o) {
    // Each alert level gets its own spot on screen: danger top centre, warn left, good right, info bottom centre.
    this.box = box; this.q = {};
    for (const lv of ['danger', 'warn', 'good', 'info']) { const q = document.createElement('div'); q.className = 'alq ' + lv; box.append(q); this.q[lv] = q; }
    this.flash = flash; this.o = o; this.cool = new Map(); this.lastPos = null; this.history = [];
    this.speaking = null; this.pending = null; this.voices = [];
    const ss = this.ss = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    if (ss) { const load = () => { try { this.voices = ss.getVoices() || []; } catch { this.voices = []; } }; load(); try { ss.addEventListener('voiceschanged', load); } catch { } }
  }
  clear() { this.cool.clear(); this.lastPos = null; this.history.length = 0; for (const q of Object.values(this.q)) q.replaceChildren(); if (this.ss) try { this.ss.cancel(); } catch { } this.speaking = this.pending = null; }
  // ev: { key, cd (s), level: danger|warn|good|info, prio 0-3, text, icon, x, z, sound }
  push(ev) {
    const now = performance.now() / 1000, last = this.cool.get(ev.key) || -1e9;
    if (now - last < (ev.cd ?? 4)) return false;
    this.cool.set(ev.key, now);
    if (ev.x != null) this.lastPos = { x: ev.x, z: ev.z, t: now };
    this.history.push({ ...ev, t: now }); if (this.history.length > 30) this.history.shift();
    // Banners (with their chime and the red flash) and the spoken line are switched separately in Settings.
    // Either way the spot is remembered, so the alert key still jumps there.
    if (this.o.settings.banners !== false) {
      this.banner(ev);
      const snd = ev.sound !== undefined ? ev.sound : LEVEL_SOUND[ev.level];
      if (snd) this.o.play(snd);
      if (ev.level === 'danger' && this.flash) { this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on'); }
    }
    this.say(ev.text, ev.prio || 0);
    return true;
  }
  banner(ev) {
    const d = document.createElement('div');
    d.className = 'al ' + (ev.level || 'info') + (ev.x != null ? ' go' : '');
    d.innerHTML = this.o.svg(ev.icon || 'idle');
    const t = document.createElement('span'); t.textContent = ev.text; d.append(t);
    if (ev.x != null) { d.title = this.o.tl('Click to look'); d.onclick = () => this.o.onJump(ev.x, ev.z); }
    const q = this.q[ev.level] || this.q.info;
    q.prepend(d);
    while (q.children.length > 3) q.lastChild.remove();
    setTimeout(() => d.classList.add('out'), (ev.level === 'danger' ? 6500 : 4200));
    setTimeout(() => d.remove(), (ev.level === 'danger' ? 7000 : 4700));
  }
  voiceFor(lang) {
    const V = this.voices; if (!V.length) return null;
    const pick = re => V.find(v => re.test(v.lang || ''));
    if (lang === 'zh-Hant') return pick(/^zh[-_](TW|Hant)/i) || pick(/^zh[-_]HK/i) || pick(/^zh/i) || pick(/^cmn/i);
    return pick(/^en[-_]US/i) || pick(/^en[-_]GB/i) || pick(/^en/i);
  }
  say(text, prio) {
    const S = this.o.settings, ss = this.ss;
    if (!ss || !text || S.muted || S.voice === 'off' || (S.voice === 'important' && prio < 2)) return;
    if (this.speaking) {
      if (prio > this.speaking.prio) { try { ss.cancel(); } catch { } }
      else { if (prio >= 1 && (!this.pending || prio >= this.pending.prio)) this.pending = { text, prio }; return; }
    }
    const lang = this.o.getLang(), u = new SpeechSynthesisUtterance(text), v = this.voiceFor(lang);
    u.lang = lang === 'zh-Hant' ? 'zh-TW' : 'en-US'; if (v) u.voice = v;
    u.rate = lang === 'zh-Hant' ? 1.1 : 1.08; u.volume = Math.max(0, Math.min(1, S.voiceVol ?? 1));
    const cur = this.speaking = { prio };
    const done = () => { if (this.speaking !== cur) return; this.speaking = null; const p = this.pending; this.pending = null; if (p) this.say(p.text, p.prio); };
    u.onend = done; u.onerror = done;
    setTimeout(done, 6000);
    try { ss.speak(u); } catch { this.speaking = null; }
  }
}
