// Lightweight Web Audio API synthesizer for RPG sound effects (zero external assets)

const MUTE_STORAGE_KEY = 'kaz_audio_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playClick();
    }
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, volume: number, cutoffHz = 900, delaySec = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(now);
    source.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(540, 680, 0.06, 'triangle', 0.08);
  }

  public playAttack() {
    this.playNoiseBurst(0.09, 0.14, 1800);
    this.playTone(320, 110, 0.12, 'sawtooth', 0.1);
  }

  public playMagic() {
    this.playTone(440, 880, 0.22, 'sine', 0.11, 0);
    this.playTone(660, 1180, 0.24, 'triangle', 0.08, 0.05);
    this.playTone(880, 1320, 0.22, 'sine', 0.06, 0.11);
  }

  public playHit(isCrit = false) {
    this.playNoiseBurst(0.11, isCrit ? 0.2 : 0.14, isCrit ? 2200 : 850);
    this.playTone(isCrit ? 240 : 150, 52, 0.16, 'square', isCrit ? 0.14 : 0.1);
    if (isCrit) {
      this.playTone(920, 1480, 0.18, 'triangle', 0.1, 0.03);
    }
  }

  public playFocus() {
    this.playTone(392, 523.25, 0.22, 'sine', 0.09, 0);
    this.playTone(523.25, 659.25, 0.25, 'sine', 0.08, 0.08);
  }

  public playEventOpen() {
    this.playTone(523.25, 523.25, 0.28, 'sine', 0.08, 0);
    this.playTone(659.25, 659.25, 0.3, 'triangle', 0.07, 0.09);
    this.playTone(783.99, 783.99, 0.36, 'sine', 0.08, 0.18);
  }

  public playDialoguePage() {
    // Soft parchment page-turn rustle + warm subtle dialogue chime
    this.playNoiseBurst(0.085, 0.045, 1150, 0);
    this.playTone(440, 523.25, 0.12, 'sine', 0.055, 0.025);
    this.playTone(659.25, 659.25, 0.14, 'triangle', 0.04, 0.06);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, idx === 3 ? 0.45 : 0.18, 'triangle', 0.11, idx * 0.12);
    });
  }

  public playLevelUp() {
    // Bright ascending RPG fanfare chord (C5 -> E5 -> G5 -> B5 -> C6)
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, idx) => {
      const isFinal = idx === notes.length - 1;
      this.playTone(
        n,
        n,
        isFinal ? 0.42 : 0.14,
        isFinal ? 'sine' : 'triangle',
        isFinal ? 0.12 : 0.09,
        idx * 0.075
      );
    });
    // Subtle shimmer harmonic on the final note
    this.playTone(1318.5, 1567.98, 0.34, 'sine', 0.06, 0.3);
  }

  public playAscensionFanfare() {
    // Epic brassy RPG ascension fanfare (D4 -> A4 -> D5 -> F#5 -> A5 + shimmering chord!)
    const melody = [
      { freq: 293.66, dur: 0.16, delay: 0.0, vol: 0.11 },
      { freq: 440.0, dur: 0.16, delay: 0.11, vol: 0.12 },
      { freq: 587.33, dur: 0.2, delay: 0.22, vol: 0.13 },
      { freq: 739.99, dur: 0.22, delay: 0.35, vol: 0.13 },
      { freq: 880.0, dur: 0.68, delay: 0.48, vol: 0.14 },
    ];
    melody.forEach((n) => {
      this.playTone(n.freq, n.freq, n.dur, 'triangle', n.vol, n.delay);
      this.playTone(n.freq * 0.5, n.freq * 0.5, n.dur, 'sine', n.vol * 0.55, n.delay);
    });
    // Radiant harmonic crown chord (D5 + F#5 + A5 + D6)
    this.playTone(587.33, 587.33, 0.72, 'sine', 0.08, 0.48);
    this.playTone(739.99, 739.99, 0.72, 'sine', 0.07, 0.5);
    this.playTone(1174.66, 1174.66, 0.75, 'sine', 0.075, 0.54);
  }

  public playDefeat() {
    const notes = [329.63, 293.66, 261.63, 220.0];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.96, 0.28, 'sawtooth', 0.07, idx * 0.16);
    });
  }

  private campfireTimer: number | null = null;

  public startCampfireAmbience() {
    if (typeof window === 'undefined' || this.campfireTimer !== null) return;
    const schedulePop = () => {
      if (!this.muted) {
        // Subtle warm fire crackle + occasional soft wood snap
        this.playNoiseBurst(0.035 + Math.random() * 0.04, 0.022 + Math.random() * 0.02, 520 + Math.random() * 480);
        if (Math.random() < 0.38) {
          this.playTone(120 + Math.random() * 140, 65, 0.04, 'triangle', 0.025, 0.02);
        }
      }
      this.campfireTimer = window.setTimeout(schedulePop, 260 + Math.random() * 520);
    };
    this.campfireTimer = window.setTimeout(schedulePop, 300);
  }

  public stopCampfireAmbience() {
    if (this.campfireTimer !== null) {
      window.clearTimeout(this.campfireTimer);
      this.campfireTimer = null;
    }
  }

  public playWoodPickup() {
    // Crisp wooden piece lift off parchment
    this.playTone(230, 310, 0.055, 'triangle', 0.09, 0);
    this.playNoiseBurst(0.06, 0.04, 950, 0.01);
  }

  public playWoodClack() {
    // Dry resonant tabletop wood piece landing impact ("clack")
    this.playNoiseBurst(0.045, 0.2, 1350, 0);
    this.playTone(185, 84, 0.075, 'triangle', 0.22, 0);
    this.playTone(540, 290, 0.032, 'sine', 0.11, 0.005);
  }

  public playDiceRoll() {
    // Crisp wooden dice tumble on tabletop + destiny chime for tiebreaker!
    const taps = [0, 0.07, 0.145, 0.23, 0.33];
    taps.forEach((delaySec, idx) => {
      this.playNoiseBurst(0.025, 0.11 - idx * 0.012, 1500 + idx * 140, delaySec);
      this.playTone(
        260 + idx * 45,
        150 + idx * 20,
        0.04,
        'triangle',
        0.09,
        delaySec
      );
    });
    this.playTone(587.33, 880, 0.26, 'sine', 0.1, 0.4);
  }

  public playWoodToken() {
    // Tactile tabletop wooden pawn pickup + soft parchment slide + resonant wood thock on landing
    this.playTone(210, 145, 0.055, 'triangle', 0.11, 0);
    this.playNoiseBurst(0.16, 0.045, 650, 0.04);
    this.playTone(165, 92, 0.085, 'sine', 0.18, 0.41);
    this.playNoiseBurst(0.055, 0.12, 900, 0.41);
  }

  public playForgeHammer() {
    // Metallic anvil clang (3 rhythmic hammer strikes)
    const strikes = [0, 0.17, 0.34];
    strikes.forEach((delaySec, idx) => {
      this.playNoiseBurst(0.055, 0.14, 2400 + idx * 250, delaySec);
      this.playTone(980 + idx * 90, 520 + idx * 40, 0.18, 'triangle', 0.14, delaySec);
      this.playTone(1740 + idx * 120, 1420, 0.14, 'sine', 0.075, delaySec + 0.008);
    });
  }

  public playForgeSuccess(isNewDiscovery = false) {
    // Warm resonant quench hiss + bright golden triumph chord
    this.playNoiseBurst(0.16, 0.08, 3200, 0);
    const notes = isNewDiscovery
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(
        n,
        n,
        idx === notes.length - 1 ? 0.5 : 0.18,
        idx === notes.length - 1 ? 'sine' : 'triangle',
        0.11,
        0.08 + idx * 0.08
      );
    });
  }

  public playForgeFail() {
    // Dull fizzle + descending hollow clunk
    this.playNoiseBurst(0.22, 0.11, 680, 0);
    this.playTone(260, 140, 0.22, 'sawtooth', 0.07, 0.04);
    this.playTone(190, 110, 0.26, 'triangle', 0.08, 0.16);
  }

  public playBossPhase2() {
    // Deep dramatic boss phase 2 roar / war-horn + tectonic rumble
    this.playNoiseBurst(0.45, 0.2, 420, 0);
    this.playTone(110, 58, 0.65, 'sawtooth', 0.16, 0);
    this.playTone(146.83, 73.42, 0.72, 'triangle', 0.14, 0.06);
    this.playTone(220, 164.81, 0.55, 'sawtooth', 0.09, 0.18);
    this.playNoiseBurst(0.25, 0.14, 1200, 0.34);
  }
}

export const sound = new SoundEngine();
