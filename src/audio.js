// Sound: effects, voices and music. Far-off things arrive late, because sound is slow and canyons are big.
import { V, clamp, pick } from './core.js';
const LOOP = { wind: 1, saw: 1, fuse: 1, heart: 1, mcalm: 1, mwave: 1, mboss: 1 };
const b64 = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; };
export const audio = {
  ctx: null, raw: {}, buf: {}, rate: 1, muted: false, ear: V(), fwd: V(0, 0, -1), up: V(0, 1, 0), live: new Set(), music: null, musicId: '', voiceUntil: 0,
  load(sound, voice) { this.raw = { ...sound, ...voice }; },
  start() { // must run inside a tap, click or VR entry
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : .72; const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .18; this.master.connect(comp).connect(c.destination);
    this.fx = c.createGain(); this.fx.connect(this.master); this.vo = c.createGain(); this.vo.gain.value = 1.15; this.vo.connect(this.master); this.mu = c.createGain(); this.mu.gain.value = .34; this.mu.connect(this.master);
    for (const k of ['shot', 'bolt', 'reload', 'ding', 'boom', 'splash', 'crack', 'cannon', 'whistle', 'bonk', 'dirt', 'ricochet', 'wind', 'mcalm', 'mwave', 'pop', 'cash', 'slow']) this.get(k);
    this.loop('wind', { vol: .55 }).then(h => { this.windH = h; }); if (this.musicId) { const m = this.musicId; this.musicId = ''; this.song(m); }
  },
  get(id) { if (!this.buf[id]) this.buf[id] = this.raw[id] && this.ctx ? this.ctx.decodeAudioData(b64(this.raw[id])).catch(() => null) : Promise.resolve(null); return this.buf[id]; },
  setEar(p, f, u) { this.ear.copy(p); this.fwd.copy(f); this.up.copy(u); if (!this.ctx) return; const l = this.ctx.listener, t = this.ctx.currentTime; if (l.positionX) { l.positionX.setTargetAtTime(p.x, t, .02); l.positionY.setTargetAtTime(p.y, t, .02); l.positionZ.setTargetAtTime(p.z, t, .02); l.forwardX.setTargetAtTime(f.x, t, .02); l.forwardY.setTargetAtTime(f.y, t, .02); l.forwardZ.setTargetAtTime(f.z, t, .02); l.upX.setTargetAtTime(u.x, t, .02); l.upY.setTargetAtTime(u.y, t, .02); l.upZ.setTargetAtTime(u.z, t, .02); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); } },
  // o: vol, rate, pos, delay, slow (follow slow motion), near (no speed-of-sound delay), ref (metres before it fades)
  async play(id, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return null; const asked = this.ctx.currentTime, b = await this.get(id); if (!b) return null; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; const base = o.rate || 1; s.playbackRate.value = base * (o.slow === false ? 1 : this.rate); g.gain.value = o.vol ?? 1; let last = s.connect(g), when = Math.max(c.currentTime, asked + (o.delay || 0));
    if (o.pos) { const p = c.createPanner(), d = o.pos.distanceTo(this.ear); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 60; p.rolloffFactor = 1; p.maxDistance = 5000; const near = d < 1 ? 1 : 1; const q = this._toward(o.pos, d, near); if (p.positionX) { p.positionX.value = q.x; p.positionY.value = q.y; p.positionZ.value = q.z; } else p.setPosition(q.x, q.y, q.z); last = last.connect(p); if (!o.near) when += Math.min(2.6, d / 343); s._p = p; }
    last.connect(o.bus === 'vo' ? this.vo : this.fx); if (LOOP[id]) { s.loop = true; s.loopStart = .25; s.loopEnd = b.duration - .25; s.start(when, .25); } else s.start(when); const h = { s, g, p: s._p, base, slow: o.slow !== false, stop: (t = .15) => { try { g.gain.setTargetAtTime(0, c.currentTime, t / 3); s.stop(c.currentTime + t * 2); } catch { /* already over */ } } }; this.live.add(h); s.onended = () => this.live.delete(h); return h;
  },
  _q: V(), _toward(p) { return this._q.copy(p); },
  move(h, pos) { if (h?.p?.positionX) { const t = this.ctx.currentTime; h.p.positionX.setTargetAtTime(pos.x, t, .03); h.p.positionY.setTargetAtTime(pos.y, t, .03); h.p.positionZ.setTargetAtTime(pos.z, t, .03); } },
  loop(id, o = {}) { return this.play(id, { ...o, near: true, slow: false }); },
  setRate(r) { if (Math.abs(r - this.rate) < .01) return; this.rate = r; if (!this.ctx) return; const t = this.ctx.currentTime; for (const h of this.live) if (h.slow) h.s.playbackRate.setTargetAtTime(h.base * r, t, .04); this.mu.gain.setTargetAtTime(.34 * (r < .9 ? .35 : 1), t, .1); },
  async song(id) { if (this.musicId === id) return; this.musicId = id; if (!this.ctx) return; const old = this.music; this.music = null; if (old) { const t = this.ctx.currentTime; old.g.gain.setTargetAtTime(0, t, .35); old.s.stop(t + 2); } if (!id) return; const b = await this.get(id); if (!b || this.musicId !== id) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = .25; s.loopEnd = b.duration - .25; g.gain.value = 0; g.gain.setTargetAtTime(id === 'mcalm' ? .8 : .72, c.currentTime + .1, .5); s.connect(g).connect(this.mu); s.start(c.currentTime + .1, .25); this.music = { s, g }; },
  duck(on) { if (this.ctx) this.mu.gain.setTargetAtTime(on ? .13 : .34, this.ctx.currentTime, .12); },
  mute(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : .72, this.ctx.currentTime, .05); },
};

/* ------------------------------------------------ Barb and everybody else ------------------------------------------------ */
export const voices = {
  lines: null, now: null, queue: [], used: {}, lastEnd: 0, onLine: () => {}, clock: 0,
  text(id) { for (const w in this.lines) if (this.lines[w][id]) return [w, this.lines[w][id]]; return ['', '']; },
  // prio 0 chatter (skipped when busy), 1 normal, 2 must be heard now
  say(ids, prio = 1, gap = 0) {
    let id = ids; if (Array.isArray(ids)) { const key = ids.join(); let left = this.used[key]; if (!left || !left.length) left = this.used[key] = [...ids]; id = pick(left); left.splice(left.indexOf(id), 1); }
    if (prio === 0 && (this.now || this.queue.length || this.clock - this.lastEnd < 3.5)) return; if (prio === 1 && this.queue.length > 1) return; if (prio === 2) { this.queue = this.queue.filter(q => q.prio === 2); if (this.now && this.now.prio < 2) this.cut(); } this.queue.push({ id, prio, gap });
  },
  cut() { if (this.now) { this.now.h?.stop(.05); this.now = null; this.onLine(null); audio.duck(false); } },
  hush() { this.queue = []; this.cut(); },
  update(dt) {
    this.clock += dt; if (this.now) { if (this.clock >= this.now.end) { this.now = null; this.lastEnd = this.clock; this.onLine(null); if (!this.queue.length) audio.duck(false); } return; }
    if (!this.queue.length) return; const q = this.queue[0]; if (this.clock - this.lastEnd < Math.max(.18, q.gap)) return; this.queue.shift(); const [who, text] = this.text(q.id); if (!text) return; const n = this.now = { ...q, end: this.clock + 1.2 + text.length * .062, h: null }; this.onLine({ who, text }); audio.duck(true);
    audio.play(q.id, { bus: 'vo', slow: false, vol: who === 'captain' ? .95 : 1 }).then(h => { if (!h) return; if (this.now !== n) return h.stop(.05); n.h = h; n.end = this.clock + h.s.buffer.duration + .1; });
  },
  shout(id, pos, vol = 1, delayed = true) { const [who] = this.text(id); audio.play(id, { pos, vol: vol * 1.5, ref: who === 'captain' ? 170 : 95, near: !delayed, bus: 'vo', rate: 1 + (Math.random() - .5) * .10 }); },
};
export const near = (p, r) => clamp(1 - p.distanceTo(audio.ear) / r);
