// All sound is synthesized live with the Web Audio API: effects, kart engines, and an original generative soundtrack.
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], phryg: [0, 1, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10] };
const SONGS = {
  menu:  { bpm: 104, root: 45, scale: 'dorian', prog: [0, 5, 3, 4], style: 'chill', seed: 11 },
  ember: { bpm: 124, root: 38, scale: 'dorian', prog: [0, 3, 5, 4], style: 'drive', seed: 21 },
  wood:  { bpm: 114, root: 43, scale: 'major', prog: [0, 4, 5, 3], style: 'bounce', seed: 31 },
  neon:  { bpm: 118, root: 40, scale: 'minor', prog: [0, 5, 2, 6], style: 'synth', seed: 41 },
  gear:  { bpm: 130, root: 36, scale: 'minor', prog: [0, 0, 3, 4], style: 'march', seed: 51 },
  prism: { bpm: 102, root: 41, scale: 'lydian', prog: [0, 1, 5, 4], style: 'chill', seed: 61 },
  boss:  { bpm: 152, root: 38, scale: 'phryg', prog: [0, 1, 0, 6], style: 'drive', seed: 71 },
  race0: { bpm: 158, root: 38, scale: 'dorian', prog: [0, 3, 5, 4], style: 'race', seed: 81 },
  race1: { bpm: 152, root: 43, scale: 'major', prog: [0, 4, 5, 3], style: 'race', seed: 82 },
  race2: { bpm: 160, root: 40, scale: 'minor', prog: [0, 5, 2, 6], style: 'race', seed: 83 },
  race3: { bpm: 164, root: 36, scale: 'mixo', prog: [0, 6, 3, 4], style: 'race', seed: 84 },
  race4: { bpm: 156, root: 41, scale: 'lydian', prog: [0, 1, 5, 4], style: 'race', seed: 85 },
};
const VOICES = [ // pitch, rate, blip frequency for the seven heroes + narrator + villain
  { p: 0.75, r: 0.95, f: 180 }, { p: 1.9, r: 1.25, f: 720 }, { p: 1.35, r: 1.1, f: 520 }, { p: 1.5, r: 1.05, f: 600 },
  { p: 1.15, r: 0.9, f: 440 }, { p: 1.7, r: 1.3, f: 880 }, { p: 0.45, r: 0.85, f: 130 }, { p: 1.0, r: 1.0, f: 330 }, { p: 0.1, r: 0.7, f: 90 },
];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const audio = {
  ctx: null, ready: false, musicVol: 0.6, sfxVol: 0.8, voiceOn: true, song: null, songName: null, _timer: null, _eng: null,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 5; this.comp.connect(c.destination);
    this.sfxG = c.createGain(); this.sfxG.connect(this.comp);
    this.musG = c.createGain(); this.musG.connect(this.comp);
    this.echo = c.createDelay(1); this.echo.delayTime.value = 0.28; const fb = c.createGain(); fb.gain.value = 0.32;
    this.echo.connect(fb); fb.connect(this.echo); const eo = c.createGain(); eo.gain.value = 0.35; this.echo.connect(eo); eo.connect(this.musG);
    const len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf; this.ready = true; this.setVol();
    if (this._pending) { const p = this._pending; this._pending = null; this.music(p); }
  },
  setVol() { if (!this.ready) return; this.sfxG.gain.value = this.sfxVol; this.musG.gain.value = this.musicVol * 0.55; },

  tone(type, f0, f1, dur, vol = 0.3, delay = 0, dest) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxG); o.start(t); o.stop(t + dur + 0.03);
  },
  noise(dur, vol = 0.3, ftype = 'lowpass', f0 = 2000, f1 = 300, delay = 0, dest) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  },
  sfx(name, v = 1, p = 1) {
    if (!this.ready) return;
    const T = (...a) => this.tone(...a), N = (...a) => this.noise(...a);
    switch (name) {
      case 'jump': T('square', 300 * p, 620 * p, 0.14, 0.13 * v); break;
      case 'jump2': T('square', 480 * p, 900 * p, 0.13, 0.12 * v); break;
      case 'land': N(0.09, 0.2 * v, 'lowpass', 500, 120); break;
      case 'swing': N(0.11, 0.16 * v, 'bandpass', 2400 * p, 600); break;
      case 'hit': N(0.1, 0.32 * v, 'lowpass', 1800, 200); T('square', 190 * p, 70, 0.1, 0.2 * v); break;
      case 'bighit': N(0.3, 0.5 * v, 'lowpass', 1200, 60); T('sine', 130, 34, 0.35, 0.5 * v); break;
      case 'hurt': T('sawtooth', 380, 110, 0.22, 0.22 * v); break;
      case 'spark': T('sine', 990 * p, 1480 * p, 0.09, 0.14 * v); T('sine', 1480 * p, 1980 * p, 0.12, 0.12 * v, 0.06); break;
      case 'heart': T('sine', 660, 880, 0.12, 0.2 * v); T('sine', 880, 1320, 0.16, 0.2 * v, 0.1); break;
      case 'shoot': T('sawtooth', 900 * p, 240, 0.13, 0.13 * v); break;
      case 'zap': T('sawtooth', 1500, 180, 0.2, 0.16 * v); N(0.15, 0.14 * v, 'highpass', 3000, 900); break;
      case 'transform': T('sawtooth', 110, 880, 0.45, 0.2 * v); T('square', 220, 1760, 0.45, 0.1 * v, 0.05); N(0.5, 0.2 * v, 'bandpass', 400, 5000); break;
      case 'special': T('triangle', 240, 960, 0.25, 0.25 * v); N(0.3, 0.22 * v, 'bandpass', 900, 3000); break;
      case 'dash': N(0.18, 0.2 * v, 'bandpass', 900, 3200); break;
      case 'checkpoint': [523, 659, 784, 1047].forEach((f, i) => T('triangle', f, f, 0.22, 0.2 * v, i * 0.09)); break;
      case 'gate': T('sine', 220, 440, 0.5, 0.25 * v); T('sine', 330, 660, 0.5, 0.2 * v, 0.1); break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { T('square', f, f, 0.26, 0.15 * v, i * 0.13); T('triangle', f / 2, f / 2, 0.26, 0.2 * v, i * 0.13); }); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => T('triangle', f, f * 0.97, 0.34, 0.22 * v, i * 0.2)); break;
      case 'click': T('square', 660, 660, 0.04, 0.08 * v); break;
      case 'select': T('square', 660, 990, 0.08, 0.12 * v); T('square', 990, 1320, 0.1, 0.1 * v, 0.07); break;
      case 'back': T('square', 500, 330, 0.09, 0.1 * v); break;
      case 'count': T('square', 440, 440, 0.16, 0.2 * v); break;
      case 'go': T('square', 880, 880, 0.5, 0.22 * v); T('sawtooth', 440, 440, 0.5, 0.12 * v); break;
      case 'boost': N(0.55, 0.3 * v, 'bandpass', 500, 4200); T('sawtooth', 160, 520, 0.5, 0.16 * v); break;
      case 'drift': N(0.16, 0.12 * v, 'highpass', 2600, 3800); break;
      case 'turbo': T('square', 700 * p, 1400 * p, 0.1, 0.12 * v); break;
      case 'item': [660, 880, 1100, 1320].forEach((f, i) => T('square', f, f, 0.06, 0.1 * v, i * 0.05)); break;
      case 'spin': T('sawtooth', 700, 160, 0.5, 0.2 * v); N(0.4, 0.2 * v, 'bandpass', 1500, 500); break;
      case 'boom': N(0.5, 0.5 * v, 'lowpass', 900, 50); T('sine', 110, 30, 0.45, 0.5 * v); break;
      case 'slime': T('sine', 300, 120, 0.2, 0.2 * v); N(0.12, 0.1 * v, 'lowpass', 700, 200); break;
      case 'shield': T('sine', 500, 1000, 0.3, 0.16 * v); T('sine', 750, 1500, 0.3, 0.1 * v, 0.04); break;
      case 'lap': [784, 1047, 1319].forEach((f, i) => T('square', f, f, 0.14, 0.14 * v, i * 0.1)); break;
      case 'wall': N(0.08, 0.16 * v, 'lowpass', 700, 150); break;
      case 'roar': T('sawtooth', 120, 50, 0.9, 0.35 * v); N(0.9, 0.3 * v, 'lowpass', 600, 100); break;
      case 'warn': T('square', 880, 880, 0.08, 0.12 * v); T('square', 880, 880, 0.08, 0.12 * v, 0.14); break;
    }
  },
  blip(voice) { const v = VOICES[voice] || VOICES[7]; this.tone('square', v.f * (0.9 + Math.random() * 0.25), v.f, 0.045, 0.06); },
  speak(voice, text) {
    if (!this.voiceOn || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text), v = VOICES[voice] || VOICES[7];
      u.pitch = Math.max(0.1, Math.min(2, v.p)); u.rate = v.r; u.volume = Math.min(1, this.sfxVol);
      const vs = speechSynthesis.getVoices().filter((x) => /^en/i.test(x.lang)); if (vs.length) u.voice = vs[voice % vs.length];
      speechSynthesis.speak(u);
    } catch (e) { /* speech is optional */ }
  },
  hush() { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { } },

  // kart engine: two detuned oscillators through a low-pass, pitch follows speed
  engine(on, speed = 0, boost = 0) {
    if (!this.ready) return;
    if (!on) { if (this._eng) { const e = this._eng; e.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); setTimeout(() => { try { e.o1.stop(); e.o2.stop(); } catch (x) { } }, 300); this._eng = null; } return; }
    if (!this._eng) {
      const c = this.ctx, o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxG); o1.start(); o2.start(); this._eng = { o1, o2, f, g };
    }
    const e = this._eng, t = this.ctx.currentTime, fr = 52 + speed * 120 + boost * 40;
    e.o1.frequency.setTargetAtTime(fr, t, 0.06); e.o2.frequency.setTargetAtTime(fr * 0.502, t, 0.06);
    e.f.frequency.setTargetAtTime(380 + speed * 1500, t, 0.08); e.g.gain.setTargetAtTime(0.055 + speed * 0.05, t, 0.08);
  },

  // ---------- generative soundtrack ----------
  music(name) {
    if (!this.ready) { this._pending = name; return; }
    if (this.songName === name) return;
    this.stopMusic(); const def = SONGS[name]; if (!def) return;
    this.songName = name;
    let s = def.seed * 9973; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const sc = SCALES[def.scale], deg = (d) => def.root + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
    // a four-bar lead phrase (8th notes), built from chord tones with passing notes, in AABA form
    const phrase = (bias) => { const out = []; let cur = 4 + bias; for (let b = 0; b < 4; b++) for (let i = 0; i < 8; i++) { const ch = def.prog[b % def.prog.length]; if (rnd() < (i % 2 ? 0.42 : 0.14)) { out.push(null); continue; } if (i === 0 || rnd() < 0.45) cur = ch + [0, 2, 4, 7][Math.floor(rnd() * 4)]; else cur += rnd() < 0.5 ? 1 : -1; cur = Math.max(ch - 1, Math.min(ch + 9, cur)); out.push(cur); } return out; };
    const A = phrase(0), B = phrase(3), lead = [...A, ...A, ...B, ...A];
    const st = { def, step: 0, next: this.ctx.currentTime + 0.08, lead, deg, rnd };
    this.song = st;
    this._timer = setInterval(() => this._sched(), 30);
  },
  stopMusic() { if (this._timer) clearInterval(this._timer); this._timer = null; this.song = null; this.songName = null; },
  _sched() {
    const st = this.song; if (!st || !this.ready) return; const c = this.ctx, d = st.def, spb = 60 / d.bpm / 4;
    if (st.next < c.currentTime - 0.5) st.next = c.currentTime + 0.05; // tab was in the background: skip ahead
    while (st.next < c.currentTime + 0.14) { this._step(st, st.step, st.next, spb); st.step++; st.next += spb; }
  },
  _note(type, midi, t, dur, vol, dest, cut) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = mtof(midi);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(cut * 0.3, t + dur); o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(dest || this.musG); o.start(t); o.stop(t + dur + 0.02);
  },
  _step(st, n, t, spb) {
    const d = st.def, bar = Math.floor(n / 16), s = n % 16, ch = d.prog[bar % d.prog.length], deg = st.deg, sty = d.style;
    const dly = t - this.ctx.currentTime, fill = bar % 8 === 7 && s >= 12;
    // drums
    const kick = sty === 'race' || sty === 'drive' ? (s % 4 === 0 || (s === 14 && bar % 2)) : sty === 'march' ? (s % 8 === 0 || s === 6) : sty === 'chill' ? (s === 0 || s === 10) : (s === 0 || s === 8 || s === 11);
    const snare = s === 4 || s === 12 || fill;
    const hat = sty === 'race' ? true : sty === 'chill' ? s % 4 === 2 : s % 2 === 0;
    if (kick) this.tone('sine', 150, 40, 0.16, 0.5, dly, this.musG);
    if (snare) this.noise(0.12, sty === 'chill' ? 0.12 : 0.22, 'highpass', 1400, 900, dly, this.musG);
    if (hat) this.noise(0.03, s % 4 === 2 ? 0.07 : 0.04, 'highpass', 7000, 6000, dly, this.musG);
    // bass
    const bassOn = sty === 'race' ? s % 2 === 0 : sty === 'drive' ? (s % 2 === 0 || s === 15) : sty === 'march' ? s % 4 === 0 || s % 8 === 6 : sty === 'bounce' ? [0, 3, 6, 8, 11, 14].includes(s) : [0, 6, 8, 14].includes(s);
    if (bassOn) this._note('sawtooth', deg(ch) + (s % 8 === 6 || s === 14 ? 12 : 0), t, spb * 1.8, 0.16, this.musG, 700);
    // pad / chord stabs
    if (s === 0) for (const k of [0, 2, 4]) this._note('triangle', deg(ch + k) + 12, t, spb * 15, 0.035, this.musG);
    if ((sty === 'race' || sty === 'synth' || sty === 'bounce') && (s === 4 || s === 10)) for (const k of [0, 2, 4]) this._note('square', deg(ch + k) + 12, t, spb * 1.2, 0.022, this.musG, 2400);
    // arpeggio
    if (sty !== 'march' && s % 2 === 1 || sty === 'march' && s % 4 === 2) this._note('square', deg(ch + [0, 2, 4, 7][(s >> 1) % 4]) + 24, t, spb * 0.9, 0.022, this.echo, 3000);
    // lead (enters after a 4-bar intro, rests every fourth 8-bar block)
    if (s % 2 === 0 && bar >= 4 && Math.floor(bar / 8) % 4 !== 3) {
      const L = st.lead, idx = ((bar - 4) % 16) * 8 + s / 2, nd = L[idx % L.length];
      if (nd !== null) { const type = sty === 'chill' ? 'triangle' : 'square'; this._note(type, deg(nd) + 24, t, spb * 1.9, 0.06, this.musG, 3600); this._note('sine', deg(nd) + 24, t, spb * 1.9, 0.03, this.echo); }
    }
  },
};
