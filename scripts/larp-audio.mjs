/**
 * Erzeugt die Musik und Effekte für Larpmaxxer – komplett synthetisch (eigene Komposition, frei nutzbar).
 *
 *   node scripts/larp-audio.mjs            → public/audio/music/larp.mp3, larp-finale.mp3 und public/audio/sfx/larp-*.wav
 *
 * Stil: „Mittelalter-Phonk“ – Laute und Mönchschor treffen auf Kuhglocken-Melodie, verzerrten 808 und Trap-Hi-Hats.
 * Braucht ffmpeg für das MP3.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SR = 44100;
const root = new URL('..', import.meta.url).pathname;

// ------------------------------------------------------------------ Werkzeuge
let seed = 1234567;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function buffer(seconds) {
  return [new Float32Array(Math.ceil(seconds * SR)), new Float32Array(Math.ceil(seconds * SR))];
}
function addMono(buf, at, samples, gain = 1, pan = 0) {
  const s0 = Math.floor(at * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < samples.length; i++) {
    const j = s0 + i;
    if (j >= buf[0].length) break;
    buf[0][j] += samples[i] * gl;
    buf[1][j] += samples[i] * gr;
  }
}

/** einfacher Ein-Pol-Filter */
function lowpass(x, cutoff) {
  const out = new Float32Array(x.length);
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) out[i] = y += a * (x[i] - y);
  return out;
}
function highpass(x, cutoff) {
  const lp = lowpass(x, cutoff);
  return x.map((v, i) => v - lp[i]);
}
/** Bandpass (biquad) */
function bandpass(x, f, q) {
  const w = (2 * Math.PI * f) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(w), a2 = 1 - alpha;
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

// ------------------------------------------------------------------ Instrumente
function kick(len = 0.45) {
  const n = Math.floor(len * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 45 + 120 * Math.exp(-t * 30);
    ph += (2 * Math.PI * f) / SR;
    out[i] = Math.tanh(Math.sin(ph) * Math.exp(-t * 7) * 2.2) + (i < 200 ? rand() * 0.4 * (1 - i / 200) : 0);
  }
  return out;
}

/** 808 mit Glide und Verzerrung – das Phonk-Herz */
function bass808(note, len) {
  const n = Math.floor(len * SR);
  const out = new Float32Array(n);
  const f0 = midi(note);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = f0 * (1 + 1.2 * Math.exp(-t * 40));
    ph += (2 * Math.PI * f) / SR;
    const env = Math.min(1, t * 200) * Math.exp(-t * 1.6) * (t > len - 0.03 ? (len - t) / 0.03 : 1);
    out[i] = Math.tanh(Math.sin(ph) * 3.2) * env;
  }
  return lowpass(out, 900);
}

function clap() {
  const n = Math.floor(0.35 * SR);
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // mehrere schnelle Schläge
    const burst = [0, 0.011, 0.022].reduce((a, o) => a + (t >= o ? Math.exp(-(t - o) * 90) : 0), 0) * 0.5 + Math.exp(-t * 14) * 0.7;
    noise[i] = rand() * burst;
  }
  const body = bandpass(noise, 1500, 0.8);
  // Tonanteil (Snare)
  for (let i = 0; i < n; i++) body[i] += Math.sin((2 * Math.PI * 190 * i) / SR) * Math.exp((-i / SR) * 25) * 0.35;
  return body.map((v) => Math.tanh(v * 2.2));
}

function hat(open = false) {
  const len = open ? 0.25 : 0.05;
  const n = Math.floor(len * SR);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rand() * Math.exp((-i / SR) * (open ? 14 : 70));
  return highpass(bandpass(x, 9000, 0.7), 6000);
}

/** gestimmte 808-Kuhglocke – die typische Phonk-Melodie */
function cowbell(note, len = 0.32) {
  const n = Math.floor(len * SR);
  const out = new Float32Array(n);
  const f1 = midi(note);
  const f2 = f1 * 1.4836;
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += f1 / SR;
    p2 += f2 / SR;
    const sq = (p1 % 1 < 0.5 ? 1 : -1) + (p2 % 1 < 0.5 ? 1 : -1);
    const env = Math.exp(-t * 9) * 0.8 + Math.exp(-t * 40) * 0.4;
    out[i] = sq * env * 0.5;
  }
  return bandpass(out, f1 * 2.1, 1.4).map((v) => Math.tanh(v * 2.5) * 0.9);
}

/** Laute: gezupfte Saite (Karplus-Strong) */
function lute(note, len = 1.2, bright = 0.5) {
  const n = Math.floor(len * SR);
  const out = new Float32Array(n);
  const period = Math.round(SR / midi(note));
  const line = new Float32Array(period);
  for (let i = 0; i < period; i++) line[i] = rand();
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const next = (idx + 1) % period;
    const v = line[idx];
    line[idx] = (v + line[next]) * 0.5 * (0.994 + bright * 0.005);
    out[i] = v;
    idx = next;
  }
  return lowpass(out, 3500).map((v, i) => v * Math.min(1, i / 40));
}

/** Mönchschor „Aaah“: verstimmte Sägezähne durch zwei Formanten */
function choir(notes, len) {
  const n = Math.floor(len * SR);
  const raw = new Float32Array(n);
  for (const note of notes) {
    for (const det of [-0.11, 0, 0.13]) {
      const f = midi(note) * 2 ** (det / 12);
      let ph = rand();
      for (let i = 0; i < n; i++) {
        const vib = 1 + 0.004 * Math.sin((2 * Math.PI * 5.2 * i) / SR + det * 10);
        ph += (f * vib) / SR;
        raw[i] += ((ph % 1) * 2 - 1) * 0.12;
      }
    }
  }
  const a = bandpass(raw, 720, 3);
  const b = bandpass(raw, 1150, 4);
  const c = lowpass(raw, 400);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.5) * Math.min(1, (len - t) / 0.6);
    out[i] = (a[i] * 1.1 + b[i] * 0.6 + c[i] * 0.5) * env;
  }
  return out;
}

/** dumpfe Kriegstrommel */
function taiko() {
  const n = Math.floor(0.9 * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (70 + 40 * Math.exp(-t * 18))) / SR;
    out[i] = (Math.sin(ph) * Math.exp(-t * 4.5) + rand() * Math.exp(-t * 30) * 0.3) * 0.9;
  }
  return lowpass(out, 1200);
}

/** Hall: ein paar Kammfilter */
function reverb(buf, mix = 0.25) {
  for (const ch of buf) {
    const dry = Float32Array.from(ch);
    for (const [d, g] of [[0.0297, 0.6], [0.0371, 0.55], [0.0411, 0.5], [0.0437, 0.48]]) {
      const delay = Math.floor(d * SR * (ch === buf[1] ? 1.07 : 1));
      const tmp = new Float32Array(dry.length);
      for (let i = 0; i < dry.length; i++) tmp[i] = dry[i] + (i >= delay ? tmp[i - delay] * g : 0);
      for (let i = 0; i < dry.length; i++) ch[i] += tmp[i] * mix * 0.25;
    }
  }
}

function master(buf, peak = 0.36) {
  let max = 0;
  for (const ch of buf) for (let i = 0; i < ch.length; i++) {
    ch[i] = Math.tanh(ch[i] * 1.2);
    max = Math.max(max, Math.abs(ch[i]));
  }
  for (const ch of buf) for (let i = 0; i < ch.length; i++) ch[i] *= peak / (max || 1);
}

function writeWav(path, buf, channels = 2, rate = SR) {
  const n = buf[0].length;
  const data = Buffer.alloc(n * channels * 2);
  for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) data.writeInt16LE(Math.round(clamp(buf[c][i], -1, 1) * 32767), (i * channels + c) * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}

// ------------------------------------------------------------------ Komposition
/**
 * d-Moll, 128 BPM. Akkordfolge i – VI – VII – V (Dm – B♭ – C – A): klingt nach Ritterfilm.
 * sections: Liste von [Takte, Teile]
 */
function track({ bpm = 128, sections, seedValue = 99, finale = false }) {
  seed = seedValue;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = sections.reduce((a, [n]) => a + n, 0);
  const buf = buffer(bars * bar + 1.5);
  const verb = buffer(bars * bar + 1.5);
  const chords = [
    { root: 38, notes: [62, 65, 69] }, // Dm
    { root: 34, notes: [58, 62, 65] }, // Bb
    { root: 36, notes: [60, 64, 67] }, // C
    { root: 33, notes: [57, 61, 64] }, // A
  ];
  // Kuhglocken-Riff (16tel; null = Pause), passend zu den Akkorden
  const riffs = [
    [74, null, 77, null, 81, 79, null, 77, 74, null, 72, null, 74, null, 77, 76],
    [74, null, 77, null, 82, 81, null, 77, 74, null, 77, null, 79, null, 77, 74],
    [76, null, 79, null, 84, 81, null, 79, 76, null, 72, null, 76, null, 79, 76],
    [73, null, 76, null, 81, 79, null, 76, 73, null, 69, null, 73, 76, 79, 81],
  ];
  const cache = new Map();
  const memo = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));
  let b = 0;
  for (const [count, parts] of sections) {
    for (let k = 0; k < count; k++, b++) {
      const t0 = b * bar;
      const ch = chords[b % 4];
      const has = (p) => parts.includes(p);
      // Laute: gebrochene Akkorde in Achteln
      if (has('lute')) {
        const arp = [ch.notes[0] - 12, ch.notes[1] - 12, ch.notes[2] - 12, ch.notes[0], ch.notes[2] - 12, ch.notes[1], ch.notes[0], ch.notes[1] - 12];
        arp.forEach((n, i) => addMono(verb, t0 + i * beat * 0.5, memo(`l${n}`, () => lute(n, 1.1)), 0.3, i % 2 ? 0.35 : -0.35));
      }
      if (has('choir')) addMono(verb, t0, choir([ch.notes[0] - 12, ch.notes[1] - 12, ch.notes[2] - 12], bar + 0.3), 0.55, 0);
      if (has('taiko')) for (const s of [0, 1.5, 2, 3]) addMono(buf, t0 + s * beat, memo('taiko', taiko), 0.75, 0);
      if (has('drums')) {
        // halbe Zeit: Kick auf 1 und 2½, Clap auf 3
        for (const s of [0, 1.5, 2.75]) addMono(buf, t0 + s * beat, memo('kick', () => kick()), 0.9, 0);
        addMono(buf, t0 + 2 * beat, memo('clap', clap), 0.55, 0);
        for (let i = 0; i < 16; i++) {
          // Hi-Hat-Rollen am Taktende
          if ((b % 4 === 3 && i >= 12) || (finale && i >= 14)) {
            for (let r = 0; r < 2; r++) addMono(buf, t0 + (i + r * 0.5) * beat * 0.25, memo('hat', () => hat()), 0.16, 0.3);
          } else addMono(buf, t0 + i * beat * 0.25, memo('hat', () => hat()), i % 4 === 2 ? 0.2 : 0.12, 0.3);
        }
        if (b % 2 === 1) addMono(buf, t0 + 3.5 * beat, memo('ohat', () => hat(true)), 0.12, -0.3);
      }
      if (has('bass')) {
        addMono(buf, t0, bass808(ch.root, beat * 1.45), 0.75, 0);
        addMono(buf, t0 + 1.5 * beat, bass808(ch.root, beat * 1.2), 0.7, 0);
        addMono(buf, t0 + 2.75 * beat, bass808(b % 2 ? ch.root + 12 : ch.root, beat * 1.2), 0.65, 0);
      }
      if (has('bell')) {
        const riff = riffs[b % 4];
        riff.forEach((n, i) => n && addMono(buf, t0 + i * beat * 0.25, memo(`c${n}`, () => cowbell(n)), 0.3, 0.15));
      }
    }
  }
  reverb(verb, 0.9);
  for (let c = 0; c < 2; c++) for (let i = 0; i < buf[c].length; i++) buf[c][i] += verb[c][i];
  master(buf);
  return buf;
}

// ------------------------------------------------------------------ Effekte
function braam() {
  seed = 7;
  const len = 3.2;
  const raw = new Float32Array(Math.floor(len * SR));
  for (const note of [26, 33, 38, 39]) {
    for (const det of [-0.08, 0.08]) {
      const f = midi(note) * 2 ** (det / 12);
      let ph = rand();
      for (let i = 0; i < raw.length; i++) {
        ph += f / SR;
        raw[i] += ((ph % 1) * 2 - 1) * 0.2;
      }
    }
  }
  // Filter öffnet sich, dann Ausklingen
  const out = new Float32Array(raw.length);
  let y = 0;
  for (let i = 0; i < raw.length; i++) {
    const t = i / SR;
    const cut = 150 + 2400 * Math.min(1, t / 0.25) * Math.exp(-t * 0.8);
    const a = 1 - Math.exp((-2 * Math.PI * cut) / SR);
    y += a * (raw[i] - y);
    out[i] = Math.tanh(y * 3) * Math.min(1, t * 30) * Math.exp(-t * 0.9);
  }
  const k = kick(1);
  for (let i = 0; i < k.length; i++) out[i] += k[i] * 0.8;
  return out;
}

function riser() {
  seed = 11;
  const len = 1.6;
  const n = Math.floor(len * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (200 + 1800 * (t / len) ** 2) / SR;
    out[i] = (rand() * 0.6 + Math.sin(2 * Math.PI * ph) * 0.4) * (t / len) ** 2;
  }
  return highpass(out, 400);
}

function impact() {
  seed = 13;
  const out = kick(1.4).map((v) => v * 1.1);
  const n = out.length;
  for (let i = 0; i < n; i++) out[i] += rand() * Math.exp((-i / SR) * 6) * 0.35;
  return lowpass(out, 2500);
}

function bell() {
  return cowbell(81, 0.5);
}

function toMono(x) {
  let max = 0;
  for (const v of x) max = Math.max(max, Math.abs(v));
  const y = x.map((v) => (v / (max || 1)) * 0.38);
  return [y, y];
}

// ------------------------------------------------------------------ Ausgabe
const tmp = mkdtempSync(join(tmpdir(), 'larp-'));
function mp3(name, buf) {
  const wav = join(tmp, `${name}.wav`);
  writeWav(wav, buf);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', join(root, 'public/audio/music', `${name}.mp3`)]);
  console.log('♪', name);
}

mp3(
  'larp',
  track({
    sections: [
      [4, ['lute', 'choir']],
      [4, ['lute', 'choir', 'drums', 'bass']],
      [8, ['lute', 'drums', 'bass', 'bell']],
      [4, ['choir', 'taiko', 'lute']],
      [8, ['lute', 'choir', 'drums', 'bass', 'bell']],
    ],
  }),
);
mp3(
  'larp-finale',
  track({
    bpm: 136,
    seedValue: 5,
    finale: true,
    sections: [
      [2, ['choir', 'taiko']],
      [8, ['choir', 'drums', 'bass', 'bell', 'lute']],
      [4, ['choir', 'taiko', 'bell']],
      [8, ['choir', 'drums', 'bass', 'bell', 'lute']],
    ],
  }),
);
for (const [name, fn] of [['larp-braam', braam], ['larp-riser', riser], ['larp-impact', impact], ['larp-bell', bell]]) {
  writeWav(join(root, 'public/audio/sfx', `${name}.wav`), toMono(fn()).slice(0, 1), 1, SR);
  console.log('♪', name);
}
rmSync(tmp, { recursive: true, force: true });
