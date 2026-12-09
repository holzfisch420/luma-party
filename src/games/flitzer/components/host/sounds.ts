/**
 * Geräusche für Hügelflitzer: Aufnahmen für Effekte, dazu ein synthetischer Motor (WebAudio),
 * dessen Drehzahl dem schnellsten Kart im Bild folgt.
 */
import { audioCtx, sfxBus } from '../../../../app/audio/engine';
import { playSfx, preloadSfx } from '../../../../app/audio/sfx';

preloadSfx(['count-tick', 'count-go', 'checkpoint', 'crash', 'thunk-1', 'thunk-2', 'thunk-3', 'whoosh-big', 'powerup', 'win', 'cheer', 'fanfare', 'splash', 'boing', 'explosion-small', 'whoosh', 'applause']);

export const flitzerSounds = {
  beep: (go = false) => playSfx(go ? 'count-go' : 'count-tick', { vol: 0.8 }),
  nitro: () => {
    playSfx('powerup', { vol: 0.6 });
    playSfx('whoosh-big', { vol: 0.7, delay: 0.05 });
  },
  land: (v: number) => playSfx((['thunk-1', 'thunk-2', 'thunk-3'] as const)[Math.floor(Math.random() * 3)]!, { vol: Math.min(0.7, 0.2 + v / 2000), vary: 0.15 }),
  crash: () => playSfx('crash', { vol: 0.55, vary: 0.1 }),
  respawn: () => playSfx('boing', { vol: 0.4 }),
  checkpoint: () => playSfx('checkpoint', { vol: 0.35 }),
  splash: (v: number) => playSfx('splash', { vol: Math.min(0.8, 0.3 + v / 1500), vary: 0.1 }),
  burn: () => {
    playSfx('explosion-small', { vol: 0.5 });
    playSfx('aww', { vol: 0.3, delay: 0.2 });
  },
  pad: () => playSfx('boing', { vol: 0.55, vary: 0.15 }),
  geyser: () => playSfx('whoosh-big', { vol: 0.6, rate: 0.7 }),
  podium: () => playSfx('applause', { vol: 0.5 }),
  finish: (place: number) => {
    playSfx(place === 1 ? 'win' : 'fanfare', { vol: 0.75 });
    playSfx('cheer', { vol: place === 1 ? 0.6 : 0.35, delay: 0.15 });
  },
};

/** Motorbrummen: zwei verstimmte Sägezähne mit Tiefpass, Drehzahl 0…1 */
export class EngineHum {
  private nodes: { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode; lfo: OscillatorNode } | null = null;

  start() {
    const ctx = audioCtx();
    const bus = sfxBus();
    if (!ctx || !bus || this.nodes) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    filter.Q.value = 4;
    filter.connect(gain);
    gain.connect(bus);
    const osc = [0, 7].map((detune) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 45;
      o.detune.value = detune;
      o.connect(filter);
      o.start();
      return o;
    });
    // leichtes Stottern wie bei einem kleinen Motor
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 11;
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();
    this.nodes = { osc, gain, filter, lfo };
  }

  /** rpm 0…1, load = Gas gedrückt, boost = Nitro */
  set(rpm: number, load: boolean, boost: boolean) {
    const ctx = audioCtx();
    if (!ctx || !this.nodes) return;
    const t = ctx.currentTime;
    const f = 42 + rpm * 95 + (boost ? 35 : 0);
    for (const o of this.nodes.osc) o.frequency.setTargetAtTime(f, t, 0.08);
    this.nodes.filter.frequency.setTargetAtTime(300 + rpm * 900 + (load ? 400 : 0) + (boost ? 700 : 0), t, 0.1);
    this.nodes.gain.gain.setTargetAtTime(0.05 + (load ? 0.06 : 0.02) + rpm * 0.05 + (boost ? 0.05 : 0), t, 0.12);
    this.nodes.lfo.frequency.setTargetAtTime(9 + rpm * 20, t, 0.1);
  }

  stop() {
    const ctx = audioCtx();
    if (!ctx || !this.nodes) return;
    const n = this.nodes;
    this.nodes = null;
    n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    setTimeout(() => {
      for (const o of n.osc) o.stop();
      n.lfo.stop();
      n.gain.disconnect();
    }, 600);
  }
}
