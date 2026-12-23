// SHIT HAPPENS — synthesized hardcore SFX (WebAudio, no assets, offline).
// Master chain: voices -> master gain -> compressor -> destination (no clipping).
// Mute toggle also gates haptics (fx reads sound.muted via window flag to avoid cycle).
import { fx } from "./fx.js";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = localStorage.getItem("sh_muted") === "1";
    window.__shMuted = this.muted;
    // Unlock AudioContext on first user gesture anywhere.
    const unlock = () => this.init();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
  }
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 8;
      comp.attack.value = 0.002; comp.release.value = 0.14;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(comp); comp.connect(this.ctx.destination);
      // shared noise buffer
      const len = this.ctx.sampleRate;
      this._noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this._noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // distortion curve
      this._dist = this.ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(2.6 * x); }
      this._dist.curve = curve;
      this._dist.connect(this.master);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }
  toggleMute() {
    this.muted = !this.muted;
    window.__shMuted = this.muted;
    localStorage.setItem("sh_muted", this.muted ? "1" : "0");
    if (!this.muted) this.playClick();
    return this.muted;
  }
  _ready() { if (this.muted) return false; this.init(); return !!this.ctx; }
  _tone(freq, dur, type = "sawtooth", vol = 0.16, delay = 0, endFreq = null, distort = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain); gain.connect(distort ? this._dist : this.master);
    osc.start(now); osc.stop(now + dur + 0.03);
  }
  _noiseHit(dur, vol, delay = 0, filterType = "bandpass", f0 = 2400, f1 = null, q = 0.9) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource(); src.buffer = this._noise; src.loop = true;
    const flt = this.ctx.createBiquadFilter(); flt.type = filterType; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, now);
    if (f1 !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt); flt.connect(gain); gain.connect(this.master);
    src.start(now); src.stop(now + dur + 0.03);
  }
  // metallic UI tick: short resonant ping + noise click
  playClick() {
    fx.haptic("light");
    this._noiseHit(0.035, 0.10, 0, "highpass", 3200);
    this._tone(1320, 0.07, "square", 0.045, 0, 880);
    this._tone(2093, 0.05, "sine", 0.05, 0.004);
  }
  // heavy slam: sub thud + distorted crunch + metal clang
  playSlam() {
    fx.haptic("heavy");
    this._tone(120, 0.28, "sine", 0.5, 0, 38);
    this._noiseHit(0.16, 0.28, 0, "lowpass", 900, 160);
    this._tone(196, 0.18, "sawtooth", 0.16, 0, 92, true);
    this._tone(1568, 0.12, "square", 0.05, 0.01, 1046);
  }
  playLockIn() { // card slam
    fx.haptic("heavy");
    this._noiseHit(0.09, 0.16, 0, "bandpass", 3800, 700, 1.4); // flick whoosh
    this.playSlam();
  }
  playCardFlick() {
    fx.haptic("light");
    this._noiseHit(0.11, 0.14, 0, "bandpass", 900, 4200, 1.6);
  }
  playRevealPhase() {
    fx.haptic("medium");
    this._noiseHit(0.22, 0.12, 0, "bandpass", 500, 3600, 1.2);
    this._tone(110, 0.3, "sawtooth", 0.14, 0.05, 220, true);
    this._tone(220, 0.24, "sawtooth", 0.11, 0.14, 330, true);
  }
  playVote() {
    fx.haptic("medium");
    this._tone(98, 0.16, "sine", 0.34, 0, 49);
    this._noiseHit(0.07, 0.14, 0, "lowpass", 1200, 300);
  }
  playFail() { // brutal buzzer + crash
    fx.haptic("fail");
    this._tone(147, 0.34, "sawtooth", 0.2, 0, 138, true);
    this._tone(155, 0.34, "square", 0.12, 0, 146, true);
    this._noiseHit(0.3, 0.16, 0.02, "lowpass", 2600, 240);
  }
  playAirhorn() { // high-misery sting
    fx.haptic("fail");
    [466, 587, 698].forEach((f) => this._tone(f, 0.42, "sawtooth", 0.11, 0, f * 0.94, true));
    this._noiseHit(0.2, 0.06, 0, "bandpass", 1800, 1200);
  }
  playRoundWin() {
    fx.haptic("success");
    [110, 110, 165, 220].forEach((f, i) => this._tone(f, 0.22, "sawtooth", 0.18, i * 0.11, f, true)); // riff chug
    this._noiseHit(0.25, 0.1, 0.33, "highpass", 5000);
    this._tone(880, 0.3, "square", 0.06, 0.44, 1174);
  }
  playEmote() {
    fx.haptic("light");
    this._tone(740, 0.09, "square", 0.06, 0, 1180);
    this._noiseHit(0.05, 0.06, 0, "bandpass", 3000, 5200);
  }
  playVictory() {
    fx.haptic("victory");
    this.playAirhorn();
    [110, 131, 165, 220, 165, 220, 330].forEach((f, i) =>
      this._tone(f, i === 6 ? 0.7 : 0.2, "sawtooth", 0.18, 0.45 + i * 0.13, f, true));
    this._tone(55, 0.9, "sine", 0.4, 1.23, 41);
  }
}

export const sound = new SoundEngine();
