// Procedural Web Audio API sound & music engine (zero external audio dependencies)
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    this.volumes = {
      master: 0.8,
      music: 0.55,
      sfx: 0.9,
    };

    this.menuMusicNodes = null;
    this.ambienceNodes = null;
    this.isMenuMusicPlaying = false;
    this.isAmbiencePlaying = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyVolumes();
    this.noiseBuffer = this._createNoiseBuffer(2.0);
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setVolume(type, value01) {
    this.volumes[type] = Math.max(0, Math.min(1, value01));
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.volumes.master, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.volumes.music, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.03);
  }

  startMenuMusic() {
    this.init();
    if (!this.ctx || this.isMenuMusicPlaying) return;
    this.stopAmbience();

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    // Dark minor drone chord
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(55, now); // A1
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(82.41, now); // E2
    sub.type = 'sine';
    sub.frequency.setValueAtTime(36.71, now); // D1

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(3, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.18, now);
    lfoGain.gain.setValueAtTime(110, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.26, now + 1.5);

    osc1.connect(filter);
    osc2.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc1.start(now);
    osc2.start(now);
    sub.start(now);
    lfo.start(now);

    this.menuMusicNodes = { osc1, osc2, sub, lfo, gain };
    this.isMenuMusicPlaying = true;
  }

  stopMenuMusic() {
    if (!this.menuMusicNodes || !this.ctx) return;
    const { osc1, osc2, sub, lfo, gain } = this.menuMusicNodes;
    const now = this.ctx.currentTime;
    try {
      gain.gain.setTargetAtTime(0.0001, now, 0.25);
      setTimeout(() => {
        try {
          osc1.stop();
          osc2.stop();
          sub.stop();
          lfo.stop();
        } catch (_) {}
      }, 600);
    } catch (_) {}
    this.menuMusicNodes = null;
    this.isMenuMusicPlaying = false;
  }

  startAmbience() {
    this.init();
    if (!this.ctx || this.isAmbiencePlaying) return;
    this.stopMenuMusic();

    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(260, now);
    windFilter.Q.setValueAtTime(1.6, now);

    const windLfo = this.ctx.createOscillator();
    windLfo.frequency.setValueAtTime(0.11, now);
    const windLfoGain = this.ctx.createGain();
    windLfoGain.gain.setValueAtTime(130, now);
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windGain = this.ctx.createGain();
    windGain.gain.setValueAtTime(0.12, now);

    // Distant eerie sub rumble
    const drone = this.ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.setValueAtTime(43, now);
    const droneGain = this.ctx.createGain();
    droneGain.gain.setValueAtTime(0.08, now);

    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.musicGain);

    drone.connect(droneGain);
    droneGain.connect(this.musicGain);

    noise.start(now);
    windLfo.start(now);
    drone.start(now);

    this.ambienceNodes = { noise, windLfo, drone, windGain, droneGain };
    this.isAmbiencePlaying = true;
  }

  stopAmbience() {
    if (!this.ambienceNodes || !this.ctx) return;
    const { noise, windLfo, drone, windGain, droneGain } = this.ambienceNodes;
    const now = this.ctx.currentTime;
    try {
      windGain.gain.setTargetAtTime(0.0001, now, 0.2);
      droneGain.gain.setTargetAtTime(0.0001, now, 0.2);
      setTimeout(() => {
        try {
          noise.stop();
          windLfo.stop();
          drone.stop();
        } catch (_) {}
      }, 500);
    } catch (_) {}
    this.ambienceNodes = null;
    this.isAmbiencePlaying = false;
  }

  playGunshot(weaponType = 'pistol') {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Punchy low-end body
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = weaponType === 'rifle' ? 190 : 240;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    oscGain.gain.setValueAtTime(0.65, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Gunshot crack + tail
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(weaponType === 'rifle' ? 1400 : 1850, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.18);
    filter.Q.setValueAtTime(0.8, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(weaponType === 'rifle' ? 0.78 : 0.62, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + (weaponType === 'rifle' ? 0.22 : 0.16));

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.25);
  }

  playDryFire() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.03);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playReload() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const clicks = [0, 0.35, 0.85];
    const freqs = [520, 680, 960];

    clicks.forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[idx], now + offset);
      osc.frequency.exponentialRampToValueAtTime(freqs[idx] * 0.45, now + offset + 0.06);
      gain.gain.setValueAtTime(0.24, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  playZombieHit(isHeadshot = false) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isHeadshot ? 2400 : 1200, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isHeadshot ? 0.42 : 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.1);

    if (isHeadshot) {
      const ping = this.ctx.createOscillator();
      const pGain = this.ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1400, now);
      ping.frequency.exponentialRampToValueAtTime(1950, now + 0.06);
      pGain.gain.setValueAtTime(0.18, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      ping.connect(pGain);
      pGain.connect(this.sfxGain);
      ping.start(now);
      ping.stop(now + 0.09);
    }
  }

  playZombieGrowl() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const baseFreq = 75 + Math.random() * 35;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.72, now + 0.55);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(19 + Math.random() * 10, now);
    modGain.gain.setValueAtTime(22, now);
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.setValueAtTime(2.5, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    mod.start(now);
    osc.stop(now + 0.62);
    mod.stop(now + 0.62);
  }

  playZombieAttack() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);

    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playWaveStart() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.35);
    osc.frequency.linearRampToValueAtTime(98, now + 0.9);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.05);
  }

  playGameOver() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [146.83, 138.59, 110.0, 73.42]; // Descending ominous notes

    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.28;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.32, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }
}
