/**
 * Kleine Synthesizer-Bibliothek für die selbst erzeugte Spielmusik (Larpmaxxer, Wurfgewitter):
 * Filter, Instrumente, Hall, Mastering und WAV-/MP3-Ausgabe.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const SR = 44100;

// ------------------------------------------------------------------ Werkzeuge
let seed = 1234567;
export const setSeed = (v) => {
  seed = v;
};
export const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
export const midi = (n) => 440 * 2 ** ((n - 69) / 12);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function buffer(seconds) {
  return [new Float32Array(Math.ceil(seconds * SR)), new Float32Array(Math.ceil(seconds * SR))];
}
export function addMono(buf, at, samples, gain = 1, pan = 0) {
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
export function lowpass(x, cutoff) {
  const out = new Float32Array(x.length);
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) out[i] = y += a * (x[i] - y);
  return out;
}
export function highpass(x, cutoff) {
  const lp = lowpass(x, cutoff);
  return x.map((v, i) => v - lp[i]);
}
/** Bandpass (biquad) */
export function bandpass(x, f, q) {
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
export function kick(len = 0.45) {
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
export function bass808(note, len) {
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

export function clap() {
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

export function hat(open = false) {
  const len = open ? 0.25 : 0.05;
  const n = Math.floor(len * SR);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rand() * Math.exp((-i / SR) * (open ? 14 : 70));
  return highpass(bandpass(x, 9000, 0.7), 6000);
}

/** gestimmte 808-Kuhglocke – die typische Phonk-Melodie */
export function cowbell(note, len = 0.32) {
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
export function lute(note, len = 1.2, bright = 0.5) {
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
export function choir(notes, len) {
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
export function taiko() {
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
export function reverb(buf, mix = 0.25) {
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

export function master(buf, peak = 0.36) {
  let max = 0;
  for (const ch of buf) for (let i = 0; i < ch.length; i++) {
    ch[i] = Math.tanh(ch[i] * 1.2);
    max = Math.max(max, Math.abs(ch[i]));
  }
  for (const ch of buf) for (let i = 0; i < ch.length; i++) ch[i] *= peak / (max || 1);
}

export function writeWav(path, buf, channels = 2, rate = SR) {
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


export const root = new URL('../..', import.meta.url).pathname;

/** Stereo-Puffer als MP3 (96 kbit/s) nach public/audio/music/<name>.mp3 */
export function mp3(name, buf) {
  const tmp = mkdtempSync(join(tmpdir(), 'synth-'));
  const wav = join(tmp, `${name}.wav`);
  writeWav(wav, buf);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', join(root, 'public/audio/music', `${name}.mp3`)]);
  rmSync(tmp, { recursive: true, force: true });
  console.log('♪', name);
}

/** Mono-Effekt normalisiert als WAV nach public/audio/sfx/<name>.wav */
export function sfx(name, x, peak = 0.38) {
  let max = 0;
  for (const v of x) max = Math.max(max, Math.abs(v));
  const y = x.map((v) => (v / (max || 1)) * peak);
  writeWav(join(root, 'public/audio/sfx', `${name}.wav`), [y], 1, SR);
  console.log('♪', name);
}
