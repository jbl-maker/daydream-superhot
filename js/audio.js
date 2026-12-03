/**
 * Procedural Web Audio synthesizer for SUPERHOT-style tactile audio.
 * Zero external assets; pitch and filtering subtly respond to timeScale.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.timeScale = 0.05;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setTimeScale(ts) {
    this.timeScale = ts;
  }

  _createNoiseBuffer() {
    const length = this.ctx.sampleRate * 0.6;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _pitchFactor() {
    return 0.68 + 0.36 * Math.min(1, Math.max(0.02, this.timeScale));
  }

  playPistol() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pf = this._pitchFactor();

    // Punch oscillator
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 * pf, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pf, now + 0.14);
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);

    // Crisp transient crack
    this._burstNoise(now, 0.08, 1600 * pf, 'bandpass', 0.45);
  }

  playShotgun() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pf = this._pitchFactor();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145 * pf, now);
    osc.frequency.exponentialRampToValueAtTime(32 * pf, now + 0.28);
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.31);

    this._burstNoise(now, 0.24, 900 * pf, 'lowpass', 0.72);
  }

  playKatanaSlash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pf = this._pitchFactor();

    // Plasma energy whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(500 * pf, now);
    filter.frequency.exponentialRampToValueAtTime(2600 * pf, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(380 * pf, now + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + 0.25);
  }

  playBulletSlice() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Metallic crystalline ping
    [1320, 2140].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.14);
      gain.gain.setValueAtTime(idx === 0 ? 0.32 : 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.19);
    });
  }

  playCrystalThrow() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  playCrystalReturn() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.15);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playEnemyShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pf = this._pitchFactor();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320 * pf, now);
    osc.frequency.exponentialRampToValueAtTime(90 * pf, now + 0.14);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playShatter() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pf = this._pitchFactor();

    // Glassy crystalline burst
    this._burstNoise(now, 0.22, 3200 * pf, 'highpass', 0.42);

    const freqs = [960, 1480, 2120, 2890];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.015;
      osc.frequency.setValueAtTime(f * pf, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.52 * pf, t0 + 0.14);
      gain.gain.setValueAtTime(0.16, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    });
  }

  playDash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._burstNoise(now, 0.16, 650, 'bandpass', 0.38);
  }

  playWeaponSwitch() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(740, now + 0.035);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playPlayerHit() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.45);
    gain.gain.setValueAtTime(0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.5);
    this._burstNoise(now, 0.35, 1100, 'lowpass', 0.5);
  }

  playWaveClear() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.22, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.32);
    });
  }

  playWeaponPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [380, 570, 860].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.22, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  playRailgun() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pf = this._pitchFactor();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980 * pf, now);
    osc.frequency.exponentialRampToValueAtTime(62 * pf, now + 0.28);
    gain.gain.setValueAtTime(0.58, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.31);

    this._burstNoise(now, 0.18, 2200 * pf, 'highpass', 0.45);
  }

  _burstNoise(startTime, duration, freq, filterType, volume) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}
