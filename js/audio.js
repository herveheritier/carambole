/* Sons synthétisés à la volée avec l'API Web Audio. Aucun fichier externe. */
(function (global) {
  'use strict';

  class GameAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.engine = null;
      this.noiseBuffer = null;
      this.lastCrash = 0;
    }

    init() {
      if (this.ctx) return;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (err) {
        this.ctx = null;
        return;
      }

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 22;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.22;
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Bruit blanc réutilisable pour les impacts et le turbo.
      const len = Math.floor(this.ctx.sampleRate * 0.6);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }

    resume() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, now, 0.025);
      }
    }

    startEngine() {
      this.init();
      if (!this.ctx || this.engine) return;
      const ctx = this.ctx;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;

      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 27.5;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      osc1.start();
      osc2.start();
      this.engine = { osc1: osc1, osc2: osc2, filter: filter, gain: gain };
    }

    setEngine(speed, throttle, boosting, active) {
      if (!this.engine || !this.ctx) return;
      const now = this.ctx.currentTime;
      const e = this.engine;
      const sp = Math.max(0, Math.min(Math.abs(speed), 24));
      const freq = 44 + sp * 5.6 + (boosting ? 26 : 0);
      const volume = active
        ? 0.026 + Math.min(sp, 20) / 20 * 0.034 + Math.abs(throttle) * 0.012 + (boosting ? 0.018 : 0)
        : 0;
      e.osc1.frequency.setTargetAtTime(freq, now, 0.06);
      e.osc2.frequency.setTargetAtTime(freq * 0.5, now, 0.06);
      e.filter.frequency.setTargetAtTime(260 + sp * 42 + (boosting ? 260 : 0), now, 0.08);
      e.gain.gain.setTargetAtTime(volume, now, active ? 0.07 : 0.04);
    }

    beep(freq, duration, gainLevel, type, delay) {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainLevel || 0.08, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    }

    noiseBurst(duration, gainLevel, freq, q, type, delay) {
      if (!this.ctx || !this.noiseBuffer) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type || 'bandpass';
      filter.frequency.setValueAtTime(freq || 600, t0);
      filter.Q.value = q || 1;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainLevel || 0.15, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + duration + 0.02);
    }

    crash(power) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastCrash < 0.035) return;
      this.lastCrash = now;
      const p = Math.max(0.1, Math.min(power, 1));

      // Grosse bosse métallique : sinus qui tombe vite.
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150 + p * 70, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.22 * p + 0.04, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.3);

      this.noiseBurst(0.09 + p * 0.08, 0.13 * p + 0.03, 900 + p * 900, 0.9, 'bandpass');
      this.noiseBurst(0.18, 0.035 * p, 240, 0.7, 'lowpass');
    }

    boost() {
      this.init();
      if (!this.ctx) return;
      this.noiseBurst(0.42, 0.11, 1100, 0.8, 'bandpass');
      this.beep(190, 0.3, 0.045, 'sawtooth', 0);
      this.beep(380, 0.34, 0.035, 'sawtooth', 0.05);
    }

    countdownBeep(final) {
      this.init();
      if (!this.ctx) return;
      if (final) {
        this.beep(880, 0.5, 0.11, 'square', 0);
        this.beep(1320, 0.5, 0.055, 'triangle', 0);
      } else {
        this.beep(520, 0.16, 0.085, 'square', 0);
      }
    }

    hitConfirm() {
      if (!this.ctx) return;
      this.beep(660, 0.1, 0.055, 'triangle', 0);
      this.beep(990, 0.16, 0.05, 'triangle', 0.07);
    }

    gate(lap) {
      if (!this.ctx) return;
      if (lap) {
        this.beep(660, 0.12, 0.06, 'triangle', 0);
        this.beep(880, 0.14, 0.06, 'triangle', 0.08);
        this.beep(1175, 0.24, 0.06, 'triangle', 0.16);
      } else {
        this.beep(740, 0.09, 0.05, 'triangle', 0);
        this.beep(988, 0.12, 0.045, 'triangle', 0.06);
      }
    }

    wrongWay() {
      if (!this.ctx) return;
      this.beep(196, 0.18, 0.07, 'sawtooth', 0);
      this.beep(146, 0.22, 0.06, 'sawtooth', 0.12);
    }

    fanfare(win) {
      this.init();
      if (!this.ctx) return;
      const notes = win ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [392, 523.25, 659.25];
      const start = win ? 0 : 0.05;
      for (let i = 0; i < notes.length; i++) {
        this.beep(notes[i], win ? 0.42 : 0.3, 0.09, 'triangle', start + i * 0.13);
        if (win) this.beep(notes[i] * 2, 0.3, 0.025, 'square', start + i * 0.13 + 0.02);
      }
    }

    click() {
      this.init();
      if (!this.ctx) return;
      this.beep(620, 0.055, 0.045, 'triangle', 0);
    }
  }

  global.GameAudio = GameAudio;
})(window);
