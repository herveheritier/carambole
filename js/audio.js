/* Sons synthétisés à la volée avec l'API Web Audio. Aucun fichier externe. */
(function (global) {
  'use strict';

  // Variantes de moteur. Chaque champ est une valeur de base, modifiable par l'URL
  // (voir readEngineConfig) : ?engine=electric|thermal|classic et ?enginePitch=... etc.
  const ENGINE_VARIANTS = {
    // Moteur électrique feutré : air + ronronnement doux + léger sifflement.
    electric: {
      idle: 52, range: 120, curve: 0.7,
      typeA: 'triangle', typeB: 'sine', ratioB: 2.01, detuneB: 0.8,
      gainA: 1, gainB: 0.28,
      filterBase: 240, filterSpeed: 900, filterThrottle: 650, filterBoost: 350, q: 0.9,
      breathLevel: 0.05, breathBase: 200, breathSpeed: 420, breathQ: 0.7,
      boostFlame: 0.07, boostFlameFreq: 1700, boostPitch: 0.15, accelPitch: 0.18,
      base: 0.030, speedGain: 0.026, throttleGain: 0.012, boostGain: 0.014
    },
    // Moteur thermique adouci : dents de scie graves, filtre qui s'ouvre à l'effort.
    thermal: {
      idle: 38, range: 150, curve: 0.85,
      typeA: 'sawtooth', typeB: 'sawtooth', ratioB: 0.5, detuneB: 0.6,
      gainA: 1, gainB: 0.45,
      filterBase: 260, filterSpeed: 950, filterThrottle: 750, filterBoost: 400, q: 2.0,
      breathLevel: 0.045, breathBase: 140, breathSpeed: 300, breathQ: 0.8,
      boostFlame: 0.06, boostFlameFreq: 1400, boostPitch: 0.13, accelPitch: 0.16,
      base: 0.028, speedGain: 0.034, throttleGain: 0.014, boostGain: 0.018
    },
    // Ancien son d'origine (dent de scie + carré), gardé pour comparaison.
    classic: {
      idle: 44, range: 134, curve: 1,
      typeA: 'sawtooth', typeB: 'square', ratioB: 0.5, detuneB: 0,
      gainA: 1, gainB: 1,
      filterBase: 260, filterSpeed: 1008, filterThrottle: 0, filterBoost: 260, q: 1.4,
      breathLevel: 0, breathBase: 600, breathSpeed: 0, breathQ: 0.7,
      boostFlame: 0, boostFlameFreq: 1200, boostPitch: 0.15, accelPitch: 0.10,
      base: 0.026, speedGain: 0.034, throttleGain: 0.012, boostGain: 0.018
    }
  };
  const DEFAULT_ENGINE = 'electric';

  function readEngineConfig(search) {
    let params;
    try {
      params = new global.URLSearchParams(search || '');
    } catch (err) {
      params = null;
    }
    function text(name, fallback) {
      if (!params) return fallback;
      const raw = params.get(name);
      return raw === null ? fallback : raw.trim().toLowerCase();
    }
    function num(name, fallback, min, max) {
      if (!params) return fallback;
      const raw = params.get(name);
      if (raw === null || raw === '') return fallback;
      const n = parseFloat(raw);
      if (!isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    }
    let name = text('engine', DEFAULT_ENGINE);
    if (!ENGINE_VARIANTS[name]) name = DEFAULT_ENGINE;
    return {
      name: name,
      opts: {
        pitch: num('enginePitch', 1, 0.2, 4),
        idle: num('engineIdle', 1, 0.2, 4),
        range: num('engineRange', 1, 0, 4),
        curve: num('engineCurve', null, 0.2, 3),
        volume: num('engineVolume', 1, 0, 3),
        filter: num('engineFilter', 1, 0.2, 5),
        q: num('engineQ', null, 0.2, 6),
        breath: num('engineBreath', 1, 0, 3),
        detune: num('engineDetune', 1, 0, 5),
        boost: num('engineBoost', 1, 0, 3),
        accel: num('engineAccel', 1, 0, 3),
        // Rivales : volume, portée et force de l'effet Doppler.
        oppVolume: num('engineOpponentVolume', 1, 0, 4),
        distance: num('engineDistance', 1, 0.2, 5),
        doppler: num('engineDoppler', 1, 0, 3)
      }
    };
  }

  class GameAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.engine = null;
      this.noiseBuffer = null;
      this.lastCrash = 0;
      const parsed = readEngineConfig(global.location && global.location.search);
      this.engineOpts = parsed.opts;
      // Variante du joueur : electric par défaut, modifiable par ?engine=...
      this.engineCfg = this._makeVoiceConfig(parsed.name);
      // Position et orientation du joueur, pour placer et décaler les sons des rivales.
      this.listener = { x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 1 };
    }

    _makeVoiceConfig(name) {
      const variant = ENGINE_VARIANTS[name] || ENGINE_VARIANTS[DEFAULT_ENGINE];
      const o = this.engineOpts;
      return {
        name: name,
        variant: variant,
        mult: {
          pitch: o.pitch, idle: o.idle, range: o.range,
          curve: o.curve === null ? variant.curve : o.curve,
          volume: o.volume, filter: o.filter,
          q: o.q === null ? variant.q : o.q,
          breath: o.breath, detune: o.detune, boost: o.boost, accel: o.accel
        }
      };
    }

    randomEngineVariant() {
      const names = Object.keys(ENGINE_VARIANTS);
      return names[Math.floor(Math.random() * names.length) % names.length];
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

    // Crée un moteur complet pour une variante donnée.
    _buildVoice(variantName) {
      const ctx = this.ctx;
      const cfg = this._makeVoiceConfig(variantName);
      const v = cfg.variant;
      const P = cfg.mult;

      const oscA = ctx.createOscillator();
      oscA.type = v.typeA;
      oscA.frequency.value = v.idle;

      const oscB = ctx.createOscillator();
      oscB.type = v.typeB;
      oscB.frequency.value = v.idle * v.ratioB + v.detuneB;

      const gainA = ctx.createGain();
      gainA.gain.value = v.gainA;
      const gainB = ctx.createGain();
      gainB.gain.value = v.gainB;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = v.filterBase;
      filter.Q.value = P.q;

      // Souffle d'air : le même bruit blanc que les chocs, en boucle.
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;

      const breathFilter = ctx.createBiquadFilter();
      breathFilter.type = 'bandpass';
      breathFilter.frequency.value = v.breathBase;
      breathFilter.Q.value = v.breathQ;
      const breathGain = ctx.createGain();
      breathGain.gain.value = 0;

      // Flamme du turbo : bruit plus aigu, présent seulement pendant le boost.
      const boostFilter = ctx.createBiquadFilter();
      boostFilter.type = 'bandpass';
      boostFilter.frequency.value = v.boostFlameFreq;
      boostFilter.Q.value = 0.8;
      const boostGain = ctx.createGain();
      boostGain.gain.value = 0;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      oscA.connect(gainA);
      oscB.connect(gainB);
      gainA.connect(filter);
      gainB.connect(filter);
      filter.connect(gain);
      noise.connect(breathFilter);
      breathFilter.connect(breathGain);
      breathGain.connect(gain);
      noise.connect(boostFilter);
      boostFilter.connect(boostGain);
      boostGain.connect(gain);

      // Panoramique stéréo : gauche/droite selon la direction de la voiture.
      let pan = null;
      if (ctx.createStereoPanner) {
        pan = ctx.createStereoPanner();
        pan.pan.value = 0;
        gain.connect(pan);
        pan.connect(this.master);
      } else {
        gain.connect(this.master);
      }

      oscA.start();
      oscB.start();
      noise.start();
      const voice = {
        cfg: cfg,
        oscA: oscA, oscB: oscB, noise: noise, filter: filter, gain: gain, pan: pan,
        breathFilter: breathFilter, breathGain: breathGain,
        boostFilter: boostFilter, boostGain: boostGain
      };
      noise.onended = function () {
        try {
          gain.disconnect();
          if (pan) pan.disconnect();
        } catch (err) { /* déjà libéré */ }
      };
      return voice;
    }

    _releaseVoice(voice) {
      if (!voice || !this.ctx) return;
      const now = this.ctx.currentTime;
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0, now, 0.03);
      } catch (err) { /* ignore */ }
      try {
        voice.oscA.stop(now + 0.25);
        voice.oscB.stop(now + 0.25);
        voice.noise.stop(now + 0.25);
      } catch (err) { /* déjà arrêté */ }
    }

    startEngine() {
      this.init();
      if (!this.ctx || this.engine) return;
      this.engine = this._buildVoice(this.engineCfg.name);
    }

    // Moteur d'une voiture rivale : un moteur par voiture, choisi au hasard par le jeu.
    ensureCarEngine(car) {
      if (!this.ctx) return null;
      const name = car.engineVariant || DEFAULT_ENGINE;
      if (!car._audio || car._audioVariant !== name) {
        if (car._audio) this._releaseVoice(car._audio);
        car._audio = this._buildVoice(name);
        car._audioVariant = name;
      }
      return car._audio;
    }

    // Place le moteur d'une rivale : volume selon la distance, panoramique selon la
    // direction vue par le joueur, hauteur selon la vitesse relative (effet Doppler).
    updateCarEngine(car, active) {
      if (!this.ctx) return;
      const voice = this.ensureCarEngine(car);
      if (!voice) return;
      if (!active) {
        this._applyEngine(voice, 0, 0, false, false, 0, 0, 0, 1);
        return;
      }
      const L = this.listener;
      const o = this.engineOpts;
      const dx = car.x - L.x, dz = car.z - L.z;
      const d = Math.sqrt(dx * dx + dz * dz) || 0.001;
      const ref = 16 * o.distance;
      const maxD = 110 * o.distance;
      const fade = maxD * 0.72;
      let spatial = 1 / (1 + (d / ref) * (d / ref));
      if (d > fade) spatial *= Math.max(0, (maxD - d) / (maxD - fade));
      spatial *= o.oppVolume;

      // Droite locale du joueur : rx, rz.
      const rx = -L.fz, rz = L.fx;
      let pan = (dx * rx + dz * rz) / d;
      pan = Math.max(-1, Math.min(1, pan)) * 0.85;

      // Vitesse relative le long de la ligne de vue : positive = elle s'éloigne.
      let dop = 1;
      if (o.doppler > 0) {
        const vr = ((car.vx - L.vx) * dx + (car.vz - L.vz) * dz) / d;
        const shift = Math.max(-50, Math.min(60, vr * o.doppler));
        dop = 70 / (70 + shift);
        dop = Math.max(0.55, Math.min(1.8, dop));
      }
      const speed = Math.sqrt(car.vx * car.vx + car.vz * car.vz);
      const throttle = car.input ? car.input.throttle : 0;
      this._applyEngine(voice, speed, throttle, !!car.boosting, true, 0, spatial, pan, dop);
    }

    stopCarEngine(car) {
      if (car && car._audio) this._applyEngine(car._audio, 0, 0, false, false, 0, 0, 0, 1);
    }

    // speed en unités de jeu, throttle de -1 à 1, boosting booléen, active booléen,
    // accel = variation de vitesse lissée en unités/s² (positive en accélération).
    setEngine(speed, throttle, boosting, active, accel) {
      if (!this.engine || !this.ctx) return;
      this._applyEngine(this.engine, speed, throttle, boosting, active, accel, 1, 0, 1);
    }

    // Applique vitesse, effort, boost, spatialisation et Doppler à un moteur.
    _applyEngine(voice, speed, throttle, boosting, active, accel, spatial, pan, doppler) {
      if (!voice || !this.ctx) return;
      const now = this.ctx.currentTime;
      const e = voice;
      const v = voice.cfg.variant;
      const P = voice.cfg.mult;
      const sp = Math.max(0, Math.min(Math.abs(speed), 48));
      const sn = sp / 48;
      const thr = Math.max(-1, Math.min(1, throttle || 0));
      const thrPos = Math.max(0, thr);
      const an = Math.max(-1, Math.min(1, (accel || 0) / 30));
      const spGain = Math.max(0, spatial === undefined ? 1 : spatial);
      const dop = doppler === undefined ? 1 : doppler;

      if (!active) {
        e.gain.gain.setTargetAtTime(0, now, 0.04);
        e.breathGain.gain.setTargetAtTime(0, now, 0.04);
        e.boostGain.gain.setTargetAtTime(0, now, 0.04);
        return;
      }

      // Hauteur : courbe non linéaire, puis légère hausse en accélération et en boost.
      let freq = v.idle * P.idle + v.range * P.range * Math.pow(sn, P.curve);
      freq *= 1 + an * v.accelPitch * P.accel + (boosting ? v.boostPitch * P.boost : 0);
      freq *= P.pitch * dop;
      freq = Math.max(20, Math.min(500, freq));
      e.oscA.frequency.setTargetAtTime(freq, now, 0.06);
      e.oscB.frequency.setTargetAtTime(Math.max(10, freq * v.ratioB + v.detuneB * P.detune), now, 0.06);

      // Filtre : s'ouvre avec la vitesse, l'accélérateur et le boost ; se ferme au frein moteur.
      let cut = v.filterBase + v.filterSpeed * sn + v.filterThrottle * thrPos + (boosting ? v.filterBoost * P.boost : 0);
      cut *= P.filter * (1 + an * 0.12) * (0.75 + 0.25 * dop);
      cut = Math.max(80, Math.min(cut, 6000));
      e.filter.frequency.setTargetAtTime(cut, now, 0.08);

      // Souffle : suit la vitesse, l'effort et les changements d'allure.
      const breath = v.breathLevel * P.breath *
        (0.35 + sn * 0.9 + thrPos * 0.35 + Math.abs(an) * 0.3 + (boosting ? 0.4 : 0));
      e.breathGain.gain.setTargetAtTime(breath, now, 0.09);
      let bf = (v.breathBase + v.breathSpeed * sn - (an < 0 ? -an * 120 : 0) + thrPos * 80) * P.filter * dop;
      bf = Math.max(80, Math.min(bf, 5000));
      e.breathFilter.frequency.setTargetAtTime(bf, now, 0.09);

      // Flamme du boost : monte avec la vitesse tant que le boost est actif.
      const flame = boosting ? v.boostFlame * P.boost * (0.7 + sn * 0.6) * spGain : 0;
      e.boostGain.gain.setTargetAtTime(flame, now, boosting ? 0.05 : 0.14);
      e.boostFilter.frequency.setTargetAtTime(v.boostFlameFreq * (0.75 + sn * 0.5) * dop, now, 0.08);

      const baseVol = v.base + v.speedGain * sn + v.throttleGain * Math.abs(thr) + (boosting ? v.boostGain * P.boost : 0);
      const volume = baseVol * P.volume * spGain;
      e.gain.gain.setTargetAtTime(Math.max(0, volume), now, 0.07);
      if (e.pan) e.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan || 0)), now, 0.08);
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
