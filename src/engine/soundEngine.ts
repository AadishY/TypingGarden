/**
 * Pure Web Audio API procedural botanical soundscape & foley engine.
 * Synthesizes calming organic audio in real time with zero external downloads:
 * - Serene ambient garden bed: slow-breathing pink-noise breeze, warm soft D-major-9th
 *   harmonic pad, and occasional distant wind-chime sparkles
 * - Tactile warm bamboo/marimba typing + pentatonic chime
 * - Lush flower blooming harp/kalimba chord + petal unfurl whisper
 * - Stem/vine growing rustle & unfurl shimmer
 * - Dual-layer silky watering stream & musical bubbling droplets
 * - Soft dry-leaf withering sigh on backspace
 * - Sweeping breeze & airy descending chimes when clearing all
 */

// Soothing D-major pentatonic / Lydian-tinted garden scale
const GARDEN_SCALE_HZ = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
const BLOOM_HARP_HZ = [440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
const WIND_CHIME_HZ = [880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0];

class GardenSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private unlocked = false;
  private noteCursor = 0;
  private bloomCursor = 0;
  private lastTypeAt = 0;
  private lastGrowAt = 0;
  private lastBloomAt = 0;
  private lastDropletAt = 0;

  // Ambient serene garden bed (breeze + warm harmonic pad + occasional wind chime)
  private ambientStarted = false;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padLfo: OscillatorNode | null = null;
  private chimeTimer: number | null = null;
  private visibilityBound = false;

  // Continuous dual-layer watering stream nodes
  private waterSource: AudioBufferSourceNode | null = null;
  private waterMistSource: AudioBufferSourceNode | null = null;
  private waterGain: GainNode | null = null;
  private waterLfo: OscillatorNode | null = null;
  private isWateringActive = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (nextMuted) {
      this.stopWatering();
      this.stopWindChimeLoop();
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(nextMuted ? 0 : 0.76, now, 0.05);
    }
    if (!nextMuted && this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.ensureAmbientStarted();
      this.scheduleNextWindChime();
    }
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.stopWatering();
        this.stopWindChimeLoop();
        if (this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else if (!this.muted && this.unlocked) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        this.scheduleNextWindChime();
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.muted) return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();

        // Gentle limiter/compressor keeps overlapping blooms & ambient bed silky and never clips
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 3.2;
        this.compressor.attack.value = 0.008;
        this.compressor.release.value = 0.18;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.76;

        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
        this.noiseBuffer = this.buildPinkNoiseBuffer(this.ctx, 3.0);
        this.bindVisibility();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended' && (typeof document === 'undefined' || !document.hidden)) {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.ensureAmbientStarted();
    return this.ctx;
  }

  private buildPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.058;
      b6 = white * 0.115926;
    }
    // Crossfade last 0.08s into start so looped pink noise is completely seamless
    const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.08), Math.floor(length * 0.1));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      out[length - fadeSamples + i] = out[length - fadeSamples + i] * (1 - t) + out[i] * t;
    }
    return buf;
  }

  private ensureAmbientStarted(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ambientStarted) return;
    this.ambientStarted = true;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1. Soft breathing meadow breeze (pink noise through gentle sweeping bandpass)
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const breezeFilter = ctx.createBiquadFilter();
      breezeFilter.type = 'bandpass';
      breezeFilter.frequency.value = 360;
      breezeFilter.Q.value = 0.62;

      const breezeLfo = ctx.createOscillator();
      breezeLfo.type = 'sine';
      breezeLfo.frequency.value = 0.095;
      const breezeLfoGain = ctx.createGain();
      breezeLfoGain.gain.value = 115;
      breezeLfo.connect(breezeLfoGain);
      breezeLfoGain.connect(breezeFilter.frequency);

      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(0.0001, now);
      breezeGain.gain.exponentialRampToValueAtTime(0.048, now + 2.4);

      src.connect(breezeFilter);
      breezeFilter.connect(breezeGain);
      breezeGain.connect(this.masterGain);

      src.start(now);
      breezeLfo.start(now);
      this.ambientSource = src;
      this.ambientGain = breezeGain;
      this.ambientLfo = breezeLfo;

      // 2. Warm calming harmonic garden pad (soft D3 + A3 + F#4 voices through warm lowpass)
      const padLowpass = ctx.createBiquadFilter();
      padLowpass.type = 'lowpass';
      padLowpass.frequency.value = 510;
      padLowpass.Q.value = 0.5;

      const padMaster = ctx.createGain();
      padMaster.gain.setValueAtTime(0.0001, now);
      padMaster.gain.exponentialRampToValueAtTime(0.022, now + 3.2);

      // Slow breathing shimmer on pad volume
      const padLfo = ctx.createOscillator();
      padLfo.type = 'sine';
      padLfo.frequency.value = 0.062;
      const padLfoGain = ctx.createGain();
      padLfoGain.gain.value = 0.007;
      padLfo.connect(padLfoGain);
      padLfoGain.connect(padMaster.gain);
      padLfo.start(now);
      this.padLfo = padLfo;

      const padSpecs = [
        { freq: 146.83, detune: -3, amp: 0.48 }, // D3 warm root
        { freq: 220.0, detune: 2.5, amp: 0.34 }, // A3 open fifth
        { freq: 369.99, detune: -2, amp: 0.18 }, // F#4 gentle third
      ];
      for (const spec of padSpecs) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = spec.freq;
        osc.detune.value = spec.detune;
        const vg = ctx.createGain();
        vg.gain.value = spec.amp;
        osc.connect(vg);
        vg.connect(padLowpass);
        osc.start(now);
        this.padOscs.push(osc);
      }

      padLowpass.connect(padMaster);
      padMaster.connect(this.masterGain);

      // 3. Occasional distant wind-chime sparkle
      this.scheduleNextWindChime();
    } catch {
      this.ambientStarted = false;
    }
  }

  private stopWindChimeLoop(): void {
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
  }

  private scheduleNextWindChime(): void {
    if (typeof window === 'undefined' || this.muted || this.chimeTimer !== null) return;
    const delayMs = 6800 + Math.random() * 6200;
    this.chimeTimer = window.setTimeout(() => {
      this.chimeTimer = null;
      if (this.muted || (typeof document !== 'undefined' && document.hidden)) return;
      this.playDistantWindChime();
      this.scheduleNextWindChime();
    }, delayMs);
  }

  /** Route a voice through optional gentle lowpass warmth & subtle stereo pan */
  private connectWarmOutput(
    ctx: AudioContext,
    source: AudioNode,
    cutoffHz = 2800,
    pan = 0
  ): void {
    if (!this.masterGain) return;
    let tail: AudioNode = source;
    if (cutoffHz > 0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoffHz;
      lp.Q.value = 0.55;
      tail.connect(lp);
      tail = lp;
    }
    const clampedPan = Math.max(-0.38, Math.min(0.38, pan));
    if (Math.abs(clampedPan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      tail.connect(panner);
      panner.connect(this.masterGain);
    } else {
      tail.connect(this.masterGain);
    }
  }

  /** Whisper-quiet distant botanical wind-chime sparkle for serene atmosphere */
  private playDistantWindChime(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const count = Math.random() < 0.42 ? 2 : 1;
    const baseIdx = Math.floor(Math.random() * WIND_CHIME_HZ.length);
    const pan = (Math.random() - 0.5) * 0.56;

    for (let i = 0; i < count; i++) {
      const freq = WIND_CHIME_HZ[(baseIdx + i * 2) % WIND_CHIME_HZ.length];
      const st = now + i * (0.28 + Math.random() * 0.22);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, st);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.996, st + 1.8);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.011, st + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.85);

      osc.connect(g);
      this.connectWarmOutput(ctx, g, 2400, pan + i * 0.12);
      osc.start(st);
      osc.stop(st + 1.9);
    }
  }

  /** Warm bamboo/marimba key tap + delicate botanical chime + whisper stem rustle */
  public playTypeAndGrow(char = 'a', pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const nowMs = performance.now();
    if (nowMs - this.lastTypeAt < 28) return;
    this.lastTypeAt = nowMs;

    const t = ctx.currentTime;
    const code = char.charCodeAt(0) || 65;

    // 1. Soft organic wooden/bamboo key tap
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuffer;
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.setValueAtTime(1020 + (code % 7) * 78, t);
    clickFilter.Q.value = 2.2;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, t);
    clickGain.gain.linearRampToValueAtTime(0.088, t + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

    clickSrc.connect(clickFilter);
    clickFilter.connect(clickGain);
    this.connectWarmOutput(ctx, clickGain, 3200, pan * 0.7);
    clickSrc.start(t, Math.random() * 1.6, 0.055);

    // 2. Warm organic kalimba/marimba fundamental + subtle soft overtone
    const noteIdx = (this.noteCursor + (code % 3)) % GARDEN_SCALE_HZ.length;
    this.noteCursor = (this.noteCursor + 1) % GARDEN_SCALE_HZ.length;
    const freq = GARDEN_SCALE_HZ[noteIdx];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.004, t + 0.22);

    const toneGain = ctx.createGain();
    toneGain.gain.setValueAtTime(0.0001, t);
    toneGain.gain.linearRampToValueAtTime(0.048, t + 0.01);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);

    osc.connect(toneGain);
    this.connectWarmOutput(ctx, toneGain, 2800, pan);
    osc.start(t);
    osc.stop(t + 0.32);

    // Gentle soft 2nd harmonic warmth
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t);
    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.0001, t);
    overGain.gain.linearRampToValueAtTime(0.012, t + 0.008);
    overGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    overtone.connect(overGain);
    this.connectWarmOutput(ctx, overGain, 2600, pan);
    overtone.start(t);
    overtone.stop(t + 0.16);

    // 3. Tiny foliage growth rustle shortly after keystroke
    this.playGrowRustle(0.045);
  }

  /** Subtle organic rustling shimmer as a stem/vine unfurls */
  public playGrowRustle(delaySec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const nowMs = performance.now();
    if (nowMs - this.lastGrowAt < 85) return;
    this.lastGrowAt = nowMs;

    const t = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(860, t);
    filter.frequency.exponentialRampToValueAtTime(2050, t + 0.19);
    filter.Q.value = 1.45;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.038, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t, Math.random() * 1.8, 0.27);
  }

  /**
   * Lush calming flower-blooming sound:
   * - Velvety petal-unfurl air whisper
   * - Warm plucked garden harp note + delicate ascending fifth/octave shimmer
   */
  public playFlowerBloom(intensity = 0.75, delaySec = 0, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const nowMs = performance.now();
    if (nowMs - this.lastBloomAt < 120) return;
    this.lastBloomAt = nowMs;

    const t = ctx.currentTime + delaySec;
    const level = Math.max(0.35, Math.min(1.25, intensity));

    // 1. Soft silken petal-unfurl whisper
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this.noiseBuffer;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.setValueAtTime(1350, t);
    airFilter.frequency.exponentialRampToValueAtTime(2800, t + 0.22);
    airFilter.Q.value = 1.9;

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, t);
    airGain.gain.linearRampToValueAtTime(0.022 * level, t + 0.055);
    airGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    this.connectWarmOutput(ctx, airGain, 3000, pan);
    airSrc.start(t, Math.random() * 1.8, 0.28);

    // 2. Warm garden harp fundamental + blooming fifth shimmer through soft lowpass
    const idx = this.bloomCursor % BLOOM_HARP_HZ.length;
    this.bloomCursor = (this.bloomCursor + 1 + (Math.random() < 0.35 ? 1 : 0)) % BLOOM_HARP_HZ.length;
    const root = BLOOM_HARP_HZ[idx];
    const shimmer = root * (idx % 2 === 0 ? 1.498 : 1.25); // perfect fifth or sweet major third

    const notes = [
      { freq: root, offset: 0, amp: 0.036 * level, decay: 0.56, notePan: pan },
      { freq: shimmer, offset: 0.055, amp: 0.022 * level, decay: 0.64, notePan: pan + (idx % 2 === 0 ? 0.1 : -0.1) },
    ];

    for (const n of notes) {
      const st = t + n.offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq * 0.985, st);
      osc.frequency.exponentialRampToValueAtTime(n.freq, st + 0.065);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(n.amp, st + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, st + n.decay);

      osc.connect(g);
      this.connectWarmOutput(ctx, g, 2600, n.notePan);
      osc.start(st);
      osc.stop(st + n.decay + 0.04);
    }
  }

  /** Soft breathy spacebar pause */
  public playSpace(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(104, t + 0.065);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.048, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  /** Delicate ascending dewdrop/petal unfurl chime (double-tap bloom or watered bloom) */
  public playBloomPop(bright = false, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const base = bright ? 587.33 : 493.88;
    const freqs = bright ? [base, base * 1.25, base * 1.5] : [base, base * 1.25];

    freqs.forEach((f, idx) => {
      const start = t + idx * 0.048;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.97, start);
      osc.frequency.exponentialRampToValueAtTime(f, start + 0.065);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(bright ? 0.042 : 0.032, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      osc.connect(g);
      this.connectWarmOutput(ctx, g, 2650, pan + idx * 0.06);
      osc.start(start);
      osc.stop(start + 0.46);
    });
  }

  /** Begin dual-layer silky continuous watering-can stream sound */
  public startWatering(): void {
    if (this.isWateringActive || this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    try {
      const t = ctx.currentTime;

      const masterWaterGain = ctx.createGain();
      masterWaterGain.gain.setValueAtTime(0.0001, t);
      masterWaterGain.gain.linearRampToValueAtTime(0.135, t + 0.16);
      masterWaterGain.connect(this.masterGain);

      // Layer 1: Warm aerated stream body
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'bandpass';
      bodyFilter.frequency.setValueAtTime(1180, t);
      bodyFilter.Q.value = 0.78;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 3.2;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(bodyFilter.frequency);

      src.connect(bodyFilter);
      bodyFilter.connect(masterWaterGain);

      // Layer 2: Silky fine mist shimmer from brass rose perforations
      const mistSrc = ctx.createBufferSource();
      mistSrc.buffer = this.noiseBuffer;
      mistSrc.loop = true;

      const mistFilter = ctx.createBiquadFilter();
      mistFilter.type = 'highpass';
      mistFilter.frequency.value = 2600;
      const mistGain = ctx.createGain();
      mistGain.gain.value = 0.36;

      mistSrc.connect(mistFilter);
      mistFilter.connect(mistGain);
      mistGain.connect(masterWaterGain);

      src.start(t, 0);
      mistSrc.start(t, 1.1);
      lfo.start(t);

      this.waterSource = src;
      this.waterMistSource = mistSrc;
      this.waterGain = masterWaterGain;
      this.waterLfo = lfo;
      this.isWateringActive = true;
    } catch {
      this.isWateringActive = false;
    }
  }

  /** Soft resonant musical water-droplet sparkle while pouring onto stems/letters */
  public playWaterDroplet(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const nowMs = performance.now();
    if (nowMs - this.lastDropletAt < 120) return;
    this.lastDropletAt = nowMs;

    const t = ctx.currentTime;
    const scalePick = GARDEN_SCALE_HZ[Math.floor(Math.random() * GARDEN_SCALE_HZ.length)];
    const startFreq = scalePick * (1.15 + Math.random() * 0.25);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq * 0.72, t);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.38, t + 0.058);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.025, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  /** Smoothly fade out the continuous watering stream */
  public stopWatering(): void {
    if (!this.isWateringActive) return;
    this.isWateringActive = false;

    const src = this.waterSource;
    const mist = this.waterMistSource;
    const gain = this.waterGain;
    const lfo = this.waterLfo;
    this.waterSource = null;
    this.waterMistSource = null;
    this.waterGain = null;
    this.waterLfo = null;

    if (this.ctx && gain) {
      const t = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0.0001, t, 0.05);
      window.setTimeout(() => {
        try {
          src?.stop();
          mist?.stop();
          lfo?.stop();
          src?.disconnect();
          mist?.disconnect();
          lfo?.disconnect();
          gain.disconnect();
        } catch {
          // Already stopped
        }
      }, 240);
    }
  }

  /** Soft descending dry-leaf rustle & gentle wilt sigh when Backspace withers a letter */
  public playWither(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const t = ctx.currentTime;

    // Descending soft rustle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, t);
    filter.frequency.exponentialRampToValueAtTime(320, t + 0.28);
    filter.Q.value = 1.35;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(0.068, t + 0.024);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(t, Math.random() * 1.4, 0.34);

    // Gentle muted descending sigh tone
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(369.99, t);
    osc.frequency.exponentialRampToValueAtTime(246.94, t + 0.26);

    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.0001, t);
    tGain.gain.linearRampToValueAtTime(0.036, t + 0.018);
    tGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);

    osc.connect(tGain);
    tGain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  /** Sweeping botanical breeze + airy descending garden chimes when clearing the whole canvas */
  public playClearAll(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const t = ctx.currentTime;

    // Gentle wind sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, t);
    filter.frequency.exponentialRampToValueAtTime(260, t + 0.65);
    filter.Q.value = 0.85;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(0.11, t + 0.07);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(t, 0, 0.76);

    // Cascading airy chimes
    const chord = [659.25, 587.33, 493.88, 369.99, 293.66];
    chord.forEach((freq, i) => {
      const st = t + i * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, st);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.975, st + 0.42);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.032, st + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.50);

      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.54);
    });
  }

  /** Joyful sparkling harp arpeggio when finishing a Speed Typing sentence */
  public playCelebration(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const notes = [440, 587.33, 659.25, 739.99, 880, 1174.66];
    notes.forEach((freq, i) => {
      const st = t + i * 0.068;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, st);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.044, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.56);

      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.60);
    });
  }

  /** Whisper-soft tactile glass click for UI controls */
  public playUiTick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, t);
    osc.frequency.exponentialRampToValueAtTime(510, t + 0.026);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.022, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.034);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.04);
  }
}

export const soundEngine = new GardenSoundEngine();
