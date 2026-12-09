/**
 * Erzeugt die Musik und Effekte für Larpmaxxer – komplett synthetisch (eigene Komposition, frei nutzbar).
 *
 *   node scripts/larp-audio.mjs   → public/audio/music/larp.mp3, larp-finale.mp3 und public/audio/sfx/larp-*.wav
 *
 * Stil: „Mittelalter-Phonk“ – Laute und Mönchschor treffen auf Kuhglocken-Melodie, verzerrten 808 und Trap-Hi-Hats.
 * Braucht ffmpeg für das MP3.
 */
import { addMono, bass808, buffer, choir, clap, cowbell, hat, highpass, kick, lowpass, lute, master, midi, mp3, rand, reverb, setSeed, sfx, SR, taiko } from './lib/synth.mjs';

// ------------------------------------------------------------------ Komposition
/**
 * d-Moll, 128 BPM. Akkordfolge i – VI – VII – V (Dm – B♭ – C – A): klingt nach Ritterfilm.
 * sections: Liste von [Takte, Teile]
 */
function track({ bpm = 128, sections, seedValue = 99, finale = false }) {
  setSeed(seedValue);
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
  setSeed(7);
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
  setSeed(11);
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
  setSeed(13);
  const out = kick(1.4).map((v) => v * 1.1);
  const n = out.length;
  for (let i = 0; i < n; i++) out[i] += rand() * Math.exp((-i / SR) * 6) * 0.35;
  return lowpass(out, 2500);
}

function bell() {
  return cowbell(81, 0.5);
}

// ------------------------------------------------------------------ Ausgabe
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
for (const [name, fn] of [['larp-braam', braam], ['larp-riser', riser], ['larp-impact', impact], ['larp-bell', bell]]) sfx(name, fn());
