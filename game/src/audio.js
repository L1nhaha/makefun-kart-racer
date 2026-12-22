// Synthesized sound only — no audio files. Engine hum + race jingles.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // engine: two detuned saws through a lowpass, pitch follows speed
    this.engOsc = this.ctx.createOscillator(); this.engOsc.type = 'sawtooth';
    this.engOsc2 = this.ctx.createOscillator(); this.engOsc2.type = 'square';
    const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 700;
    this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0;
    this.engOsc.connect(filt); this.engOsc2.connect(filt);
    filt.connect(this.engGain); this.engGain.connect(this.master);
    this.engOsc.start(); this.engOsc2.start();
  }
  engine(speedRatio, on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = 55 + speedRatio * 165;
    this.engOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engOsc2.frequency.setTargetAtTime(f * 0.5 + 2, t, 0.05);
    this.engGain.gain.setTargetAtTime(on && !this.muted ? 0.045 + speedRatio * 0.05 : 0, t, 0.08);
  }
  tone(freq, dur = 0.15, type = 'sine', vol = 0.22, slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur = 0.3, vol = 0.2, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t);
  }
  click() { this.tone(660, 0.07, 'triangle', 0.18); }
  count(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.16); }
  pickup() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.2, 0, i * 0.06)); }
  boost() { this.noise(0.55, 0.25, 1400); this.tone(300, 0.5, 'sawtooth', 0.1, 700); }
  shield() { this.tone(520, 0.35, 'sine', 0.2, 420); }
  banana() { this.tone(900, 0.25, 'sine', 0.18, -650); }
  spin() { this.tone(700, 0.6, 'square', 0.12, -550); this.noise(0.4, 0.12, 600); }
  bump() { this.noise(0.12, 0.2, 300); this.tone(120, 0.12, 'sine', 0.25, -50); }
  lap() { [659, 880].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.2, 0, i * 0.1)); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.22, 0, i * 0.14)); }
}
