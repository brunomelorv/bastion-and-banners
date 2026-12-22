/** Efeitos sonoros sintetizados com Web Audio (sem arquivos de áudio). */

export type SoundName =
  | 'melee'
  | 'arrow'
  | 'magic'
  | 'heal'
  | 'slam'
  | 'shield'
  | 'volley'
  | 'buff'
  | 'hex'
  | 'strike'
  | 'death'
  | 'coin'
  | 'deploy'
  | 'upgrade'
  | 'baseHit'
  | 'drums'
  | 'roar'
  | 'cleared'
  | 'victory'
  | 'defeat';

const MUTE_KEY = 'bastion.muted';

/** Intervalo mínimo (s) entre dois sons iguais, para combates cheios não virarem ruído. */
const MIN_GAP: Partial<Record<SoundName, number>> = {
  melee: 0.07,
  arrow: 0.07,
  magic: 0.09,
  heal: 0.18,
  death: 0.09,
  coin: 0.12,
  slam: 0.12,
  baseHit: 0.15,
};
const DEFAULT_GAP = 0.1;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private muted = readMuted();
  private lastPlayed = new Map<SoundName, number>();

  constructor() {
    // Navegadores só liberam áudio depois de um gesto do usuário
    const unlock = () => this.start();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // armazenamento bloqueado: a preferência vale só para esta sessão
    }
    return this.muted;
  }

  play(name: SoundName): void {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -1) < (MIN_GAP[name] ?? DEFAULT_GAP)) return;
    this.lastPlayed.set(name, now);
    this.synth(name, now);
  }

  private start(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Oscilador com envelope percussivo, deslizando de `f0` até `f1`. */
  private tone(type: OscillatorType, f0: number, f1: number, at: number, dur: number, vol: number, attack = 0.005): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  /** Ruído filtrado: impactos, sopros e explosões. */
  private hiss(filter: BiquadFilterType, f0: number, f1: number, at: number, dur: number, vol: number, q = 1): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const biquad = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = this.noise;
    src.loop = true;
    biquad.type = filter;
    biquad.Q.value = q;
    biquad.frequency.setValueAtTime(f0, at);
    biquad.frequency.exponentialRampToValueAtTime(f1, at + dur);
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(biquad).connect(gain).connect(this.master);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
  }

  private chord(notes: number[], at: number, step: number, dur: number, vol: number, type: OscillatorType = 'triangle'): void {
    notes.forEach((f, i) => this.tone(type, f, f, at + i * step, dur, vol, 0.012));
  }

  private synth(name: SoundName, t: number): void {
    const v = 0.9 + Math.random() * 0.2; // variação de tom para golpes repetidos
    switch (name) {
      case 'melee':
        this.hiss('bandpass', 2600 * v, 900, t, 0.09, 0.22, 1.4);
        this.tone('triangle', 210 * v, 90, t, 0.09, 0.2);
        break;
      case 'arrow':
        this.hiss('highpass', 2400 * v, 5200, t, 0.07, 0.1);
        this.tone('triangle', 520 * v, 170, t, 0.07, 0.12);
        break;
      case 'magic':
        this.tone('sine', 880 * v, 260, t, 0.2, 0.16);
        this.tone('triangle', 1320 * v, 520, t, 0.13, 0.07);
        break;
      case 'heal':
        this.chord([660, 880, 1108], t, 0.05, 0.3, 0.07, 'sine');
        break;
      case 'slam':
        this.tone('sine', 130 * v, 34, t, 0.45, 0.65);
        this.hiss('lowpass', 1500, 120, t, 0.4, 0.4);
        break;
      case 'shield':
        this.tone('triangle', 390, 780, t, 0.28, 0.16);
        this.tone('sine', 1170, 1180, t, 0.4, 0.07);
        break;
      case 'volley':
        for (let i = 0; i < 3; i++) this.hiss('bandpass', 1500, 4200, t + i * 0.05, 0.11, 0.16, 2);
        break;
      case 'buff':
        this.chord([294, 440, 587], t, 0.06, 0.4, 0.1, 'sawtooth');
        break;
      case 'hex':
        this.tone('sawtooth', 240, 82, t, 0.5, 0.12);
        this.tone('square', 254, 78, t, 0.5, 0.06);
        break;
      case 'strike':
        this.hiss('bandpass', 700, 5200, t, 0.12, 0.26, 2);
        this.tone('sawtooth', 640, 110, t + 0.07, 0.13, 0.13);
        break;
      case 'death':
        this.tone('sawtooth', 180 * v, 55, t, 0.24, 0.12);
        this.hiss('lowpass', 900, 200, t, 0.2, 0.13);
        break;
      case 'coin':
        this.tone('sine', 1320, 1320, t, 0.08, 0.07);
        this.tone('sine', 1980, 1980, t + 0.05, 0.16, 0.07);
        break;
      case 'deploy':
        this.tone('sine', 170, 62, t, 0.18, 0.4);
        this.hiss('lowpass', 1100, 260, t, 0.13, 0.18);
        break;
      case 'upgrade':
        this.chord([392, 523, 659, 784, 1047], t, 0.075, 0.5, 0.13);
        break;
      case 'baseHit':
        this.tone('square', 92, 42, t, 0.28, 0.24);
        this.hiss('lowpass', 1900, 160, t, 0.32, 0.36);
        break;
      case 'drums':
        for (const [dt, vol] of [[0, 0.7], [0.28, 0.45], [0.42, 0.45], [0.7, 0.8]]) {
          this.tone('sine', 118, 44, t + dt, 0.32, vol);
          this.hiss('lowpass', 520, 90, t + dt, 0.12, vol * 0.4);
        }
        break;
      case 'roar':
        this.tone('sawtooth', 125, 48, t, 1.2, 0.34, 0.12);
        this.tone('sawtooth', 93, 39, t, 1.3, 0.28, 0.15);
        this.hiss('bandpass', 420, 170, t, 1.1, 0.42, 1.2);
        break;
      case 'cleared':
        this.chord([523, 659, 784], t, 0.11, 0.42, 0.13);
        break;
      case 'victory':
        this.chord([523, 659, 784, 1047, 784, 1047], t, 0.16, 0.65, 0.17);
        break;
      case 'defeat':
        this.chord([392, 349, 311, 233], t, 0.26, 0.8, 0.15, 'sawtooth');
        break;
    }
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}
