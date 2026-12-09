/**
 * Musik für Wurfgewitter – komplett synthetisch (eigene Komposition, frei nutzbar).
 *
 *   node scripts/wurf-audio.mjs   → public/audio/music/wurf.mp3
 *
 * Stil: augenzwinkerndes Western-Duell – gepfiffene Melodie, gezupfte Gitarre, Galopp-Schlagzeug,
 * Zupfbass und ein Amboss-Schlag am Ende jeder Phrase. a-Moll, 150 BPM.
 */
import { addMono, buffer, clap, hat, kick, lowpass, lute, master, midi, mp3, rand, reverb, setSeed, SR, taiko } from './lib/synth.mjs';

/** Pfeifen: Sinus mit Vibrato, leichtem Hineingleiten und Atemgeräusch */
function whistle(note, len, from = null) {
  const n = Math.floor(len * SR);
  const out = new Float32Array(n);
  const f1 = midi(note);
  const f0 = from === null ? f1 * 0.97 : midi(from);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const glide = Math.min(1, t / 0.05);
    const vib = 1 + 0.012 * Math.sin(2 * Math.PI * 6 * t) * Math.min(1, t / 0.15);
    const f = (f0 + (f1 - f0) * glide) * vib;
    ph += f / SR;
    const env = Math.min(1, t / 0.025) * Math.min(1, (len - t) / 0.05);
    out[i] = (Math.sin(2 * Math.PI * ph) + 0.08 * Math.sin(4 * Math.PI * ph) + rand() * 0.02) * env;
  }
  return out;
}

/** Amboss: metallischer Schlag aus unharmonischen Teiltönen */
function anvil() {
  const n = Math.floor(1.2 * SR);
  const out = new Float32Array(n);
  const parts = [[523, 1], [1384, 0.6], [2112, 0.4], [3270, 0.25]];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const [f, a] of parts) v += Math.sin(2 * Math.PI * f * t) * a * Math.exp(-t * (3 + f / 900));
    out[i] = v * 0.5 + (i < 300 ? rand() * (1 - i / 300) : 0);
  }
  return out;
}

function song() {
  setSeed(42);
  const bpm = 150;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const chords = [
    { root: 45, notes: [57, 60, 64] }, // Am
    { root: 45, notes: [57, 60, 64] }, // Am
    { root: 43, notes: [55, 59, 62] }, // G
    { root: 45, notes: [57, 60, 64] }, // Am
    { root: 41, notes: [53, 57, 60] }, // F
    { root: 43, notes: [55, 59, 62] }, // G
    { root: 45, notes: [57, 60, 64] }, // Am
    { root: 40, notes: [56, 59, 64] }, // E
  ];
  // Pfeifmelodie in Achteln (null = Pause, 0 = Ton halten)
  const melodyA = [
    [69, null, 72, 74, 76, 0, 74, 72],
    [69, 0, 0, 64, 69, 72, 71, 69],
    [67, null, 71, 74, 79, 0, 77, 74],
    [76, 0, 72, null, 69, 0, 0, null],
    [72, null, 77, 76, 74, 72, 74, null],
    [71, null, 74, 72, 71, 67, 71, null],
    [72, 74, 76, 79, 81, 0, 79, 76],
    [80, 0, 76, null, 71, 0, 0, null],
  ];
  const melodyB = [
    [81, 0, 0, 79, 76, 0, 74, 76],
    [72, 0, 69, null, 72, 74, 76, null],
    [79, 0, 0, 77, 74, 0, 71, 74],
    [76, 0, 0, 0, null, null, 64, 67],
    [69, 0, 72, 0, 77, 0, 76, 74],
    [74, 0, 71, 0, 79, 0, 77, 74],
    [76, 79, 81, 0, 84, 0, 81, 79],
    [80, 0, 0, 0, 76, null, null, null],
  ];
  const sections = [
    [8, ['guitar', 'melA']],
    [8, ['guitar', 'drums', 'bass', 'melA']],
    [8, ['guitar', 'drums', 'bass', 'melB']],
    [4, ['bass', 'taiko', 'guitar']],
    [8, ['guitar', 'drums', 'bass', 'melA']],
  ];
  const bars = sections.reduce((a, [n]) => a + n, 0);
  const buf = buffer(bars * bar + 1.5);
  const verb = buffer(bars * bar + 1.5);
  const cache = new Map();
  const memo = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));
  let b = 0;
  for (const [count, parts] of sections) {
    for (let k = 0; k < count; k++, b++) {
      const t0 = b * bar;
      const i8 = b % 8;
      const ch = chords[i8];
      const has = (p) => parts.includes(p);
      if (has('guitar')) {
        // Bass-Ton auf 1 und 3, Akkord-Schlag auf die Achtel dazwischen
        for (let s = 0; s < 8; s++) {
          if (s % 4 === 0) addMono(verb, t0 + s * beat * 0.5, memo(`g${ch.notes[0] - 12}`, () => lute(ch.notes[0] - 12, 0.6)), 0.35, -0.3);
          else if (s % 2 === 1) for (const [j, n] of ch.notes.entries()) addMono(verb, t0 + s * beat * 0.5 + j * 0.012, memo(`s${n}`, () => lute(n, 0.35, 0.9)), 0.16, 0.3);
        }
      }
      if (has('bass')) {
        // Zupfbass: Grundton – Quinte
        for (let q = 0; q < 4; q++) {
          const n = q % 2 === 0 ? ch.root : ch.root + 7;
          addMono(buf, t0 + q * beat, memo(`b${n}`, () => lowpass(lute(n, 0.45, 0.2), 700)), 0.55, 0);
        }
      }
      if (has('drums')) {
        for (const s of [0, 2]) addMono(buf, t0 + s * beat, memo('kick', () => kick(0.35)), 0.7, 0);
        for (const s of [1, 3]) addMono(buf, t0 + s * beat, memo('clap', clap), 0.35, 0);
        // Galopp: x . x x
        for (let q = 0; q < 4; q++) for (const s of [0, 0.5, 0.75]) addMono(buf, t0 + (q + s) * beat, memo('hat', () => hat()), s === 0 ? 0.14 : 0.1, 0.25);
      }
      if (has('taiko')) for (const s of [0, 1.5, 2, 3, 3.5]) addMono(buf, t0 + s * beat, memo('taiko', taiko), 0.6, 0);
      const mel = has('melA') ? melodyA[i8] : has('melB') ? melodyB[i8] : null;
      if (mel) {
        let prev = null;
        mel.forEach((n, s) => {
          if (!n) return;
          // Länge: so lange gehalten wird (0)
          let len = 1;
          while (s + len < 8 && mel[s + len] === 0) len++;
          addMono(verb, t0 + s * beat * 0.5, whistle(n, len * beat * 0.5 * 0.95, prev), 0.28, 0.05);
          prev = n;
        });
      }
      // Amboss am Ende jeder 8-Takt-Phrase
      if (i8 === 7 && (has('drums') || has('melA'))) addMono(buf, t0 + 3 * beat, memo('anvil', anvil), 0.35, 0.2);
    }
  }
  reverb(verb, 0.6);
  for (let c = 0; c < 2; c++) for (let i = 0; i < buf[c].length; i++) buf[c][i] += verb[c][i];
  master(buf, 0.34);
  return buf;
}

mp3('wurf', song());
