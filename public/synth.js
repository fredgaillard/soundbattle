/**
 * Synthesizer — Web Audio API modular synthesizer
 * Chain: Oscillator -> WaveShaper -> BiquadFilter -> GainNode(ADSR) -> Analyser -> Destination
 * Optional: LFO -> LFO GainNode -> Oscillator.frequency
 */
class Synthesizer {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.oscCanvas = null;
    this.oscAnimId = null;
    this._hasSignal = false;

    this.params = {
      waveType:   'sine',
      frequency:  440,
      detune:     0,
      attack:     0.01,
      decay:      0.15,
      sustain:    0.6,
      release:    0.4,
      filterType: 'lowpass',
      filterFreq: 3000,
      filterQ:    1,
      distortion: 0,
      lfoRate:    4,
      lfoDepth:   0,
      volume:     0.7,
      duration:   0.5,
    };
  }

  /* ---- Context ---- */
  _ensureContext() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  /* ---- Params ---- */
  getParams() {
    return { ...this.params };
  }

  setParam(key, value) {
    this.params[key] = value;
  }

  /* ---- Play ---- */
  playSound(params = null, duration = null) {
    this._ensureContext();
    const p = params ? { ...params } : { ...this.params };
    const dur = duration !== null ? duration : p.duration;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    // --- Oscillator ---
    const osc = ctx.createOscillator();
    osc.type = p.waveType;
    osc.frequency.setValueAtTime(p.frequency, now);
    osc.detune.setValueAtTime(p.detune, now);

    // --- WaveShaper (distortion) ---
    const shaper = ctx.createWaveShaper();
    shaper.curve = this._makeDistortionCurve(p.distortion * 400);
    shaper.oversample = '4x';

    // --- BiquadFilter ---
    const filter = ctx.createBiquadFilter();
    filter.type = p.filterType;
    filter.frequency.setValueAtTime(p.filterFreq, now);
    filter.Q.setValueAtTime(p.filterQ, now);

    // --- ADSR Gain ---
    const gain = ctx.createGain();
    const attack  = p.attack;
    const decay   = p.decay;
    const sustain = p.sustain;
    const release = p.release;
    const totalDur = attack + decay + dur + release;

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(p.volume, now + attack);
    gain.gain.linearRampToValueAtTime(p.volume * sustain, now + attack + decay);
    gain.gain.setValueAtTime(p.volume * sustain, now + attack + decay + dur);
    gain.gain.linearRampToValueAtTime(0, now + attack + decay + dur + release);

    // --- LFO ---
    if (p.lfoDepth > 0) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(p.lfoRate, now);
      lfoGain.gain.setValueAtTime(p.lfoDepth * p.frequency * 0.5, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);
      lfo.stop(now + totalDur);
    }

    // --- Connect chain ---
    osc.connect(shaper);
    shaper.connect(filter);
    filter.connect(gain);
    gain.connect(this.analyser);

    // --- Start / Stop ---
    osc.start(now);
    osc.stop(now + totalDur);

    // Signal status for oscilloscope
    this._hasSignal = true;
    clearTimeout(this._signalTimeout);
    this._signalTimeout = setTimeout(() => {
      this._hasSignal = false;
    }, (totalDur + 0.2) * 1000);

    return { duration: totalDur };
  }

  /* ---- Distortion curve ---- */
  _makeDistortionCurve(amount) {
    const n = 256;
    const curve = new Float32Array(n);
    const k = typeof amount === 'number' ? amount : 50;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((Math.PI + k) * x) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  /* ---- Oscilloscope ---- */
  startOscilloscope(canvas) {
    this.oscCanvas = canvas;
    const loop = () => {
      this._drawOscilloscope();
      this.oscAnimId = requestAnimationFrame(loop);
    };
    loop();
  }

  _drawOscilloscope() {
    const canvas = this.oscCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0a0a1a';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(0,255,136,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    if (this.analyser && this._hasSignal) {
      // Live waveform
      const buf = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteTimeDomainData(buf);

      ctx.shadowBlur = 4;
      ctx.shadowColor = '#00ff88';
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1.5;
      ctx.beginPath();

      const sliceWidth = w / buf.length;
      let x = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i] / 128.0;
        const y = (v * h) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      // Static preview of current wave type
      this._drawStaticWave(ctx, w, h, this.params.waveType, this.params.distortion);
    }
  }

  _drawStaticWave(ctx, w, h, waveType, distortion) {
    ctx.shadowBlur = 4;
    ctx.shadowColor = '#00aa55';
    ctx.strokeStyle = '#00aa55';
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    const cycles = 2;
    const steps = w;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const phase = t * cycles * Math.PI * 2;
      let v = this._waveValue(waveType, phase);

      // Apply distortion
      if (distortion > 0) {
        const k = distortion * 10;
        v = ((Math.PI + k) * v) / (Math.PI + k * Math.abs(v));
      }

      // Clamp
      v = Math.max(-1, Math.min(1, v));

      const x = (i / steps) * w;
      const y = h / 2 - v * (h / 2 - 4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  _waveValue(type, phase) {
    switch (type) {
      case 'sine':
        return Math.sin(phase);
      case 'square':
        return Math.sign(Math.sin(phase));
      case 'sawtooth': {
        const norm = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        return (norm / Math.PI) - 1;
      }
      case 'triangle': {
        const norm = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const t = norm / (Math.PI * 2);
        return t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
      }
      default:
        return Math.sin(phase);
    }
  }

  /* ---- Wave Icon (static utility) ---- */
  static drawWaveIcon(canvas, waveType, color = '#00ff88') {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 0;
    ctx.beginPath();

    const cycles = 2;
    const steps = w;
    for (let i = 0; i <= steps; i++) {
      const phase = (i / steps) * cycles * Math.PI * 2;
      let v;
      switch (waveType) {
        case 'sine':
          v = Math.sin(phase);
          break;
        case 'square':
          v = Math.sign(Math.sin(phase));
          break;
        case 'sawtooth': {
          const norm = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          v = (norm / Math.PI) - 1;
          break;
        }
        case 'triangle': {
          const norm = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const t = norm / (Math.PI * 2);
          v = t < 0.5 ? 4 * t - 1 : 3 - 4 * t;
          break;
        }
        default:
          v = Math.sin(phase);
      }
      const x = (i / steps) * w;
      const y = h / 2 - v * (h / 2 - 3);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
