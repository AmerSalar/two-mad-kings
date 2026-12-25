// All sound and music is calculated here, sample by sample. There are no audio files.
const RATE = 32000;
const rand = () => Math.random() * 2 - 1;
const TAU = Math.PI * 2;

/** Builds a sound from a function of time. */
const make = (seconds, fn) => {
  const n = Math.floor(seconds * RATE);
  const out = new Float32Array(n);
  let low = 0;
  let low2 = 0;
  const noise = (cut) => (low += (rand() - low) * cut); // dull noise
  const rumble = (cut) => (low2 += (rand() - low2) * cut);
  for (let i = 0; i < n; i++) out[i] = fn(i / RATE, noise, rumble) * Math.min(1, (n - i) / 300);
  return out;
};
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
const ring = (t, f, d) => Math.sin(TAU * f * t) * Math.exp(-t / d);
const hits = (t, at, d) => (t < at ? 0 : Math.exp(-(t - at) / d));
const metal = (t, f, d) => (ring(t, f, d) + ring(t, f * 1.51, d * 0.8) * 0.7 + ring(t, f * 2.27, d * 0.6) * 0.5 + ring(t, f * 3.4, d * 0.4) * 0.3) * 0.4;
const voice = (t, f0, f1, len) => {
  // a rough shout: a buzzing tone with two vowel bands
  const k = t / len;
  const f = f0 + (f1 - f0) * Math.sin(k * Math.PI);
  let s = 0;
  for (let h = 1; h < 9; h++) s += (Math.sin(TAU * f * h * t + Math.sin(t * 60) * 0.4) / h) * Math.exp(-(((f * h - 650) / 420) ** 2)) * 1.4 + (Math.sin(TAU * f * h * t) / h) * 0.12;
  return s * Math.sin(Math.min(1, k * 6) * Math.PI * 0.5) * Math.max(0, 1 - k) ** 0.7;
};
const hornNote = (t, f, len) => {
  const a = Math.min(1, t * 9) * Math.min(1, Math.max(0, (len - t) * 7));
  let s = 0;
  for (let h = 1; h < 8; h++) s += Math.sin(TAU * f * h * t * (1 + Math.sin(t * 31) * 0.0008)) / h ** (1.9 - a * 0.7);
  return s * a * 0.4;
};

export const SOUNDS = {
  bow: () => make(0.32, (t, n) => n(0.5) * env(t, 0.004, 0.05) * 0.8 + ring(t, 190, 0.05) * 0.5 + n(0.25) * env(t, 0.05, 0.08) * 0.4),
  crossbow: () => make(0.26, (t, n) => n(0.7) * env(t, 0.002, 0.022) + ring(t, 260, 0.03) * 0.6 + ring(t, 900, 0.015) * 0.3),
  throw: () => make(0.34, (t, n) => n(0.16) * Math.sin(Math.min(1, t / 0.3) * Math.PI) * 1.4),
  sling: () => make(0.4, (t, n) => n(0.12) * Math.sin(Math.min(1, t / 0.3) * Math.PI) * (1 + Math.sin(t * 70)) * 0.9),
  ballista: () => make(0.6, (t, n) => n(0.5) * env(t, 0.003, 0.06) + ring(t, 95, 0.12) + ring(t, 310, 0.05) * 0.5),
  catapult: () => make(0.9, (t, n, r) => ring(t, 70, 0.16) + n(0.4) * env(t, 0.004, 0.05) + r(0.09) * Math.sin(Math.min(1, t / 0.7) * Math.PI) * 1.2),
  explosion: () => make(1.7, (t, n, r) => Math.tanh((r(0.05) * 6 * env(t, 0.004, 0.42) + n(0.5) * env(t, 0.002, 0.1) * 1.4 + Math.sin(TAU * (62 - t * 22) * t) * env(t, 0.004, 0.3) * 1.3) * 1.2)),
  chop: () => make(0.2, (t, n) => n(0.35) * env(t, 0.002, 0.035) * 1.1 + ring(t, 150, 0.05) * 0.7),
  stab: () => make(0.17, (t, n) => n(0.55) * env(t, 0.004, 0.028) * 0.9 + ring(t, 230, 0.03) * 0.4),
  sword: () => make(0.42, (t, n) => metal(t, 1250, 0.09) * 0.7 + n(0.6) * env(t, 0.002, 0.03)),
  mace: () => make(0.3, (t, n) => metal(t, 520, 0.05) * 0.6 + n(0.3) * env(t, 0.002, 0.04) + ring(t, 110, 0.06) * 0.7),
  metal: () => make(0.4, (t) => metal(t, 820, 0.08)),
  cleave: () => make(0.7, (t, n) => n(0.2) * Math.sin(Math.min(1, t / 0.2) * Math.PI) * (t < 0.2 ? 1 : 0) + (t > 0.17 ? metal(t - 0.17, 640, 0.11) + n(0.4) * env(t - 0.17, 0.002, 0.06) : 0)),
  smash: () => make(0.8, (t, n, r) => ring(t, 58, 0.18) * 1.3 + r(0.12) * 3 * env(t, 0.003, 0.14) + n(0.5) * env(t, 0.002, 0.04)),
  crush: () => make(0.8, (t, n) => (n(0.45) * (hits(t, 0, 0.04) + hits(t, 0.09, 0.05) + hits(t, 0.2, 0.08)) + ring(t, 130, 0.09) * 0.8) * 1.1),
  ram: () => make(0.9, (t, n, r) => ring(t, 52, 0.22) * 1.5 + ring(t, 118, 0.1) + n(0.3) * env(t, 0.003, 0.07) + r(0.1) * hits(t, 0.12, 0.2)),
  stone: () => make(0.24, (t, n) => n(0.6) * env(t, 0.002, 0.03) + ring(t, 700, 0.02) * 0.4 + ring(t, 210, 0.04) * 0.4),
  crack: () => make(0.4, (t, n) => n(0.7) * (hits(t, 0, 0.02) + hits(t, 0.05, 0.03) + hits(t, 0.12, 0.05)) + ring(t, 300, 0.05) * 0.5),
  crumble: () => make(2.0, (t, n, r) => (r(0.07) * 4 + n(0.5) * (Math.random() < 0.02 ? 3 : 0.25)) * env(t, 0.03, 0.6)),
  collapse: () => make(4.2, (t, n, r) => Math.tanh((r(0.045) * 7 + n(0.4) * (Math.random() < 0.03 ? 4 : 0.35)) * Math.min(1, t * 3) * Math.exp(-Math.max(0, t - 1.6) / 0.9))),
  fall: () => make(0.4, (t, n) => n(0.12) * (hits(t, 0.02, 0.05) * 1.8 + hits(t, 0.16, 0.05) * 1.2) + ring(t, 85, 0.06) * 0.6),
  cloth: () => make(0.3, (t, n) => n(0.3) * Math.sin(Math.min(1, t / 0.28) * Math.PI) * 0.7 + ring(t, 120, 0.04) * 0.4),
  leather: () => make(0.3, (t, n) => n(0.18) * (hits(t, 0, 0.05) + hits(t, 0.12, 0.05)) * 1.6),
  chain: () => make(0.5, (t, n) => (Math.random() < 0.05 ? rand() : 0) * env(t, 0.02, 0.14) * 1.6 + n(0.8) * env(t, 0.02, 0.1) * 0.5 + metal(t, 2300, 0.04) * 0.25),
  plate: () => make(0.6, (t, n) => metal(t, 480, 0.09) * 0.6 + (t > 0.11 ? metal(t - 0.11, 620, 0.08) * 0.5 : 0) + n(0.6) * env(t, 0.002, 0.03) * 0.6),
  wood: () => make(0.45, (t, n) => (ring(t, 210, 0.05) + (t > 0.1 ? ring(t - 0.1, 165, 0.07) : 0)) * 0.9 + n(0.35) * env(t, 0.002, 0.04)),
  fire: () => make(0.9, (t, n, r) => r(0.2) * 1.6 * Math.sin(Math.min(1, t / 0.85) * Math.PI) + (Math.random() < 0.006 ? rand() * 1.5 : 0)),
  fuse: () => make(0.9, (t, n) => n(0.95) * 0.5 * Math.min(1, t * 9) * (0.7 + 0.3 * Math.random()) * Math.min(1, (0.9 - t) * 8)),
  dig: () => make(0.45, (t, n) => n(0.28) * (hits(t, 0, 0.06) + hits(t, 0.2, 0.09)) * 1.7),
  scythe: () => make(0.35, (t, n) => n(0.5) * Math.sin(Math.min(1, t / 0.3) * Math.PI) ** 2 * 0.6),
  shout: () => make(0.42, (t, n) => voice(t, 150, 230, 0.42) + n(0.4) * 0.05),
  roar: () => make(0.95, (t, n, r) => Math.tanh((voice(t, 85, 150, 0.95) * 1.8 + r(0.2) * 0.8 * Math.sin((t / 0.95) * Math.PI)) * 1.3)),
  horn: () => make(1.3, (t) => (t < 0.35 ? hornNote(t, 220, 0.35) : hornNote(t - 0.35, 293.7, 0.95))),
  horse: () => make(0.95, (t, n) => {
    const f = 760 - 420 * t + Math.sin(t * 92) * 70;
    const neigh = t < 0.62 ? (Math.sin(TAU * f * t) * 0.35 + Math.sin(TAU * f * 2 * t) * 0.18) * Math.sin((t / 0.62) * Math.PI) : 0;
    return neigh + n(0.2) * (hits(t, 0.6, 0.03) + hits(t, 0.72, 0.03) + hits(t, 0.84, 0.03)) * 1.5;
  }),
  coin: () => make(0.3, (t) => ring(t, 1320, 0.06) * 0.3 + (t > 0.05 ? ring(t - 0.05, 1980, 0.08) * 0.3 : 0)),
  click: () => make(0.07, (t, n) => ring(t, 520, 0.012) * 0.6 + n(0.6) * env(t, 0.001, 0.006) * 0.4),
  pick: () => make(0.12, (t, n) => n(0.5) * env(t, 0.004, 0.02) * 0.6 + ring(t, 380, 0.02) * 0.4),
  deny: () => make(0.24, (t) => (ring(t, 150, 0.05) + (t > 0.09 ? ring(t - 0.09, 120, 0.06) : 0)) * 0.8),
  alert: () => make(0.8, (t) => (metal(t, 392, 0.22) + (t > 0.2 ? metal(t - 0.2, 392, 0.22) : 0)) * 0.7),
  victory: () => make(3.4, (t) => [[0, 293.7, 0.35], [0.35, 370, 0.35], [0.7, 440, 0.35], [1.05, 587.3, 2.2], [1.05, 440, 2.2], [1.05, 293.7, 2.2]].reduce((s, [a, f, l]) => s + (t >= a && t < a + l ? hornNote(t - a, f, l) * 0.6 : 0), 0)),
  defeat: () => make(3.4, (t) => [[0, 293.7, 0.6], [0.6, 261.6, 0.6], [1.2, 233.1, 0.6], [1.8, 220, 1.5], [1.8, 146.8, 1.5]].reduce((s, [a, f, l]) => s + (t >= a && t < a + l ? hornNote(t - a, f, l) * 0.6 : 0), 0)),
};
const LOUD = { explosion: 0.9, collapse: 1, crumble: 0.8, victory: 0.75, defeat: 0.75, horn: 0.5, roar: 0.6, shout: 0.4, horse: 0.5, alert: 0.5, bow: 0.3, crossbow: 0.28, stab: 0.3, chop: 0.35, sword: 0.26, mace: 0.32, fall: 0.35, stone: 0.4, cloth: 0.5, scythe: 0.1, click: 0.4, pick: 0.45, coin: 0.4, metal: 0.4 };

/** A plucked string (Karplus-Strong). */
function pluck(freq, seconds, bright) {
  const n = Math.floor(seconds * RATE);
  const out = new Float32Array(n);
  const p = Math.max(2, Math.round(RATE / freq));
  const line = Float32Array.from({ length: p }, rand);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const v = line[i % p];
    last = line[i % p] = (v * bright + line[(i + 1) % p] * (1 - bright)) * 0.9965;
    out[i] = last * Math.min(1, (n - i) / 900);
  }
  return out;
}

export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.buffers = new Map();
    this.last = new Map();
    this.voices = 0;
    this.mood = "menu";
  }
  /** Browsers only allow sound after a click or key press. */
  unlock() {
    if (this.ctx) return void (this.ctx.state === "suspended" && this.ctx.resume());
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    const squash = this.ctx.createDynamicsCompressor();
    squash.threshold.value = -16;
    squash.ratio.value = 5;
    squash.connect(this.ctx.destination);
    this.effects = this.ctx.createGain();
    this.music = this.ctx.createGain();
    this.effects.connect(squash);
    this.music.connect(squash);
    this.apply();
    this.nextBar = this.ctx.currentTime + 0.3;
    this.bar = 0;
    this.timer = setInterval(() => this.compose(), 400);
  }
  apply() {
    if (!this.ctx) return;
    this.effects.gain.setTargetAtTime(this.settings.sound ** 1.6 * 0.9, this.ctx.currentTime, 0.05);
    this.music.gain.setTargetAtTime(this.settings.music ** 1.6 * 0.42, this.ctx.currentTime, 0.1);
  }
  buffer(name, build) {
    let b = this.buffers.get(name);
    if (!b) {
      const data = build();
      b = this.ctx.createBuffer(1, data.length, RATE);
      b.copyToChannel(data, 0);
      this.buffers.set(name, b);
    }
    return b;
  }
  /** Plays a named sound. where: -1..1 is on screen; further away is quieter. */
  at(name, where = 0, { pitch = 1 } = {}) {
    if (!this.ctx || this.settings.sound <= 0 || this.ctx.state !== "running") return;
    const id = name.startsWith("place:") ? name.slice(6) : name;
    if (!SOUNDS[id]) return;
    const far = Math.max(0, Math.abs(where) - 1);
    const gain = (LOUD[id] ?? 0.55) * Math.max(0, 1 - far * 0.55);
    if (gain < 0.03) return;
    const t = this.ctx.currentTime;
    if (t - (this.last.get(id) ?? -1) < 0.05 || (this.voices > 26 && gain < 0.6)) return;
    this.last.set(id, t);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer(id, SOUNDS[id]);
    src.playbackRate.value = pitch * (0.96 + Math.random() * 0.08);
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, where * 0.7));
    src.connect(g).connect(pan).connect(this.effects);
    this.voices++;
    src.onended = () => {
      this.voices--;
      pan.disconnect();
    };
    src.start();
  }
  ui(name) {
    this.at(name, 0);
  }

  // ---- music: an endless tune in the old D Dorian mode, for lute, drone and frame drum ----
  note(midi, when, gain, len = 1.9, bright = 0.5) {
    const f = 440 * 2 ** ((midi - 69) / 12);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer(`n${midi}-${bright}`, () => pluck(f, len, bright));
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.music);
    src.start(when);
  }
  drum(when, gain, low) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer(low ? "dum" : "tek", () => (low ? make(0.5, (t, n) => Math.sin(TAU * (78 - t * 60) * t) * env(t, 0.003, 0.11) + n(0.2) * env(t, 0.002, 0.02)) : make(0.15, (t, n) => n(0.6) * env(t, 0.002, 0.02) * 0.6 + ring(t, 330, 0.02) * 0.4)));
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.music);
    src.start(when);
  }
  compose() {
    if (this.settings.music <= 0 || this.ctx.state !== "running") return void (this.nextBar = Math.max(this.nextBar, this.ctx.currentTime + 0.2));
    if (this.nextBar < this.ctx.currentTime - 1) this.nextBar = this.ctx.currentTime + 0.1;
    while (this.nextBar < this.ctx.currentTime + 1.2) {
      this.playBar(this.nextBar, this.bar++);
      this.nextBar += this.mood === "battle" ? 2.0 : 2.5;
    }
  }
  playBar(t0, bar) {
    const battle = this.mood === "battle";
    const len = battle ? 2.0 : 2.5;
    const scale = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81];
    const chords = [[50, 57, 62], [48, 55, 60], [50, 57, 65], [45, 52, 60], [53, 60, 65], [48, 55, 64], [45, 52, 57], [50, 57, 62]];
    const chord = chords[bar % 8];
    // a short theme that comes back, with small changes, so it feels like a song
    const theme = [[7, 6, 4, 3, 4, 2], [3, 4, 3, 1, 0, 1], [4, 6, 7, 8, 7, 6], [4, 3, 2, 1, 0, 0], [9, 8, 7, 6, 7, 4], [6, 4, 3, 4, 6, 4], [2, 3, 4, 3, 1, 1], [0, 2, 1, 0, 0, 0]][bar % 8];
    const rest = Math.floor(bar / 8) % 3 === 2;
    chord.forEach((n, i) => this.note(n, t0 + i * 0.03, 0.34, 2.6, 0.62));
    this.note(chord[1], t0 + len * 0.5, 0.2, 1.6, 0.62);
    this.note(chord[2], t0 + len * 0.67, 0.16, 1.6, 0.62);
    if (!rest) {
      theme.forEach((s, i) => {
        if (Math.random() < 0.12) return;
        const long = [0, 1, 1.5, 3, 4, 4.5][i] / 6;
        this.note(scale[Math.min(11, Math.max(0, s + (Math.random() < 0.1 ? 1 : 0)))], t0 + long * len + Math.random() * 0.012, i === 0 || i === 3 ? 0.42 : 0.3);
      });
    }
    const beat = len / 6;
    this.drum(t0, battle ? 0.8 : 0.4, true);
    if (battle) {
      this.drum(t0 + beat * 3, 0.6, true);
      for (const b of [1, 2, 4, 5]) this.drum(t0 + beat * b, b % 3 === 2 ? 0.3 : 0.18, false);
      if (bar % 4 === 3) this.drum(t0 + beat * 5.5, 0.4, true);
    } else this.drum(t0 + beat * 4, 0.16, false);
  }
}
