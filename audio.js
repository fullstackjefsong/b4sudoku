// All sound is synthesized with Web Audio (no audio files). Effects are short, soft and rate-limited;
// the music is a quiet lo-fi loop: dusty Rhodes chords, round bass, brushed drums, vinyl crackle, tape wobble.
const hz = n => 440 * 2 ** ((n - 69) / 12);
const BPM = 70, EIGHTH = 60 / BPM / 2, SWING = 0.07;
const CHORDS = [ // ii-V-I-vi in C, jazzy voicings
  { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
  { bass: 43, notes: [53, 57, 59, 64] }, // G13
  { bass: 36, notes: [52, 55, 59, 62] }, // Cmaj9
  { bass: 45, notes: [55, 59, 60, 64] }, // Am9
];
const PENTA = [72, 74, 76, 79, 81, 84];
const PLIP = [67, 69, 72, 74, 76, 79, 81, 84, 86];
const MIN_GAP = { hover: 0.035, pencil: 0.03, place: 0.04, error: 0.15, unit: 0.05 };

export class BeaverAudio {
  constructor() {
    this.ctx = null;
    this.sfxOn = true; this.sfxVol = 0.7;
    this.musicOn = true; this.musicVol = 0.4;
    this.active = true; this.step = 0; this.next = 0; this.timer = null; this.last = {};
  }

  unlock() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.sfx = c.createGain(); this.sfx.connect(c.destination);
      this.music = c.createGain(); this.music.gain.value = 0;
      this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 1700; this.tone.Q.value = 0.3;
      this.tone.connect(this.music); this.music.connect(c.destination);
      // Shared tape-wobble LFO for the Rhodes voices.
      this.wobble = c.createGain(); this.wobble.gain.value = 7;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.45; lfo.connect(this.wobble); lfo.start();
      this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.startCrackle();
      this.apply();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setSfx(on, vol) { this.sfxOn = on; this.sfxVol = vol; this.apply(); }
  setMusic(on, vol) { this.musicOn = on; this.musicVol = vol; this.apply(); }
  setActive(active) { this.active = active; this.apply(); }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.sfxOn && this.active ? this.sfxVol * 0.9 : 0, t, 0.02);
    const playing = this.musicOn && this.active;
    this.music.gain.setTargetAtTime(playing ? this.musicVol * 0.55 : 0, t, playing ? 0.8 : 0.15);
    if (playing && !this.timer) {
      this.next = t + 0.1;
      this.timer = setInterval(() => this.schedule(), 90);
    } else if (!playing && this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  // ---------- building blocks ----------
  osc({ f, f2 = f, type = 'sine', at = 0, dur = 0.15, vol = 0.1, attack = 0.005, out = this.sfx, detune = false }) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    if (detune) this.wobble.connect(o.detune);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    if (detune) o.onended = () => this.wobble.disconnect(o.detune);
    return o;
  }

  noise({ at = 0, dur = 0.1, vol = 0.05, type = 'bandpass', f = 1000, f2 = f, q = 1, out = this.sfx }) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    flt.type = type; flt.Q.value = q; flt.frequency.setValueAtTime(f, t);
    if (f2 !== f) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt); flt.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.02);
  }

  bing(note, at = 0, vol = 0.18) {
    const f = hz(note);
    this.osc({ f, at, dur: 1.1, vol });
    this.osc({ f: f * 2.01, at, dur: 0.5, vol: vol * 0.35 });
    this.osc({ f: f * 3.98, at, dur: 0.12, vol: vol * 0.25 });
  }

  squeak(at = 0) {
    const o = this.osc({ f: 950, f2: 1700, at, dur: 0.13, vol: 0.07, type: 'triangle' });
    this.osc({ f: 1650, f2: 1250, at: at + 0.12, dur: 0.09, vol: 0.05, type: 'triangle' });
    return o;
  }

  // ---------- public effects ----------
  play(name, arg) {
    if (!this.ctx || !this.sfxOn || !this.active) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < (MIN_GAP[name] ?? 0.02)) return;
    this.last[name] = now;
    const fx = FX[name];
    if (fx) fx.call(this, arg);
  }

  // ---------- lo-fi loop ----------
  startCrackle() {
    const c = this.ctx, len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.012 + (Math.random() < 0.00035 ? (Math.random() - 0.5) * 0.8 : 0);
    const s = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; s.loop = true; hp.type = 'highpass'; hp.frequency.value = 900; g.gain.value = 0.5;
    s.connect(hp); hp.connect(g); g.connect(this.music); s.start();
  }

  schedule() {
    const c = this.ctx;
    while (this.next < c.currentTime + 0.35) {
      const s = this.step % 8, bar = Math.floor(this.step / 8) % CHORDS.length, chord = CHORDS[bar];
      const at = this.next - c.currentTime + (s % 2 ? SWING : 0), out = this.tone;
      if (s === 0 || (s === 5 && Math.random() < 0.5)) {
        const soft = s === 0 ? 1 : 0.55;
        chord.notes.forEach((n, k) => {
          this.osc({ f: hz(n), at: at + k * 0.012, dur: s === 0 ? 3.2 : 1.4, vol: 0.05 * soft, attack: 0.02, out, detune: true });
          this.osc({ f: hz(n) * 2, at: at + k * 0.012, dur: 0.5, vol: 0.012 * soft, out, detune: true });
        });
      }
      if (s === 0 || s === 3 || (s === 6 && Math.random() < 0.6))
        this.osc({ f: hz(chord.bass + (s === 6 ? 7 : 0)), at, dur: s === 0 ? 1.2 : 0.6, vol: 0.11, attack: 0.02, out });
      if (s === 0 || s === 5) this.osc({ f: 110, f2: 45, at, dur: 0.22, vol: 0.16, out });
      if (s === 2 || s === 6) this.noise({ at, dur: 0.16, vol: 0.035, f: 1800, q: 0.6, out });
      this.noise({ at, dur: 0.035, vol: (s % 2 ? 0.008 : 0.014) * (0.7 + Math.random() * 0.6), type: 'highpass', f: 6000, out });
      if (s % 2 === 0 && Math.random() < 0.18) {
        const n = PENTA[Math.floor(Math.random() * PENTA.length)];
        this.osc({ f: hz(n), at: at + 0.02, dur: 0.9, vol: 0.022, attack: 0.01, out, detune: true });
      }
      this.next += EIGHTH; this.step++;
    }
  }
}

const FX = {
  title() { this.bing(84, 0); this.bing(88, 0.32); this.bing(91, 0.64, 0.2); this.squeak(1.05); },
  hover() { this.osc({ f: 1500, f2: 1400, dur: 0.03, vol: 0.018, type: 'triangle' }); },
  select() { this.osc({ f: 520, f2: 780, dur: 0.07, vol: 0.06 }); },
  click() { this.osc({ f: 880, f2: 640, dur: 0.05, vol: 0.06 }); },
  place(d = 5) { const f = hz(PLIP[d - 1]); this.osc({ f, f2: f * 1.26, dur: 0.13, vol: 0.13 }); this.osc({ f: f * 2, dur: 0.06, vol: 0.03 }); },
  pencil() { this.osc({ f: 2300, dur: 0.02, vol: 0.03, type: 'triangle' }); this.osc({ f: 2600, at: 0.04, dur: 0.02, vol: 0.025, type: 'triangle' }); },
  erase() { this.noise({ dur: 0.13, vol: 0.06, f: 2200, f2: 500 }); },
  undo() { this.noise({ dur: 0.14, vol: 0.05, f: 500, f2: 2400 }); },
  redo() { this.noise({ dur: 0.14, vol: 0.05, f: 2400, f2: 600 }); },
  error() {
    this.osc({ f: 392, f2: 330, dur: 0.16, vol: 0.08, type: 'triangle' });
    this.osc({ f: 294, f2: 247, at: 0.17, dur: 0.26, vol: 0.07, type: 'triangle' });
  },
  hint() { [88, 91, 96, 100].forEach((n, k) => this.osc({ f: hz(n), at: k * 0.055, dur: 0.3, vol: 0.05 })); },
  nope() { this.osc({ f: 330, dur: 0.1, vol: 0.06, type: 'triangle' }); this.osc({ f: 262, at: 0.13, dur: 0.16, vol: 0.06, type: 'triangle' }); },
  unit(count = 1) {
    this.osc({ f: 430, f2: 370, dur: 0.07, vol: 0.14 }); this.noise({ dur: 0.03, vol: 0.06, f: 1300, q: 3 });
    this.bing(84 + Math.min(count - 1, 3) * 3, 0.06, 0.1);
  },
  digit() { this.osc({ f: hz(84), dur: 0.08, vol: 0.06 }); this.osc({ f: hz(91), at: 0.08, dur: 0.14, vol: 0.06 }); },
  squeak() { this.squeak(); },
  pause() { this.osc({ f: 620, f2: 300, dur: 0.55, vol: 0.05, attack: 0.08 }); },
  levelUp() { [72, 76, 79, 84, 88].forEach((n, k) => this.osc({ f: hz(n), at: k * 0.08, dur: 0.3, vol: 0.08 })); },
  win() {
    [72, 76, 79, 84].forEach((n, k) => this.osc({ f: hz(n), at: k * 0.11, dur: 0.35, vol: 0.09, type: 'triangle' }));
    this.noise({ at: 0.5, dur: 0.16, vol: 0.22, type: 'lowpass', f: 500 }); // tail slap
    this.osc({ f: 130, f2: 55, at: 0.5, dur: 0.16, vol: 0.2 });
    this.bing(84, 0.8); this.bing(88, 1.1); this.bing(91, 1.4, 0.2); this.squeak(1.8);
  },
};
