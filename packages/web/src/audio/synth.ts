/** Bausteine für alle Klänge. Alles wird im Browser erzeugt, es gibt keine Tondateien. */
export interface Out { ctx: BaseAudioContext; to: AudioNode }

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < data.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; data[i] = seed / 0x3fffffff - 1; }
    noises.set(ctx, buffer);
  }
  return buffer;
}

function envelope({ ctx, to }: Out, t: number, gain: number, attack: number, hold: number, release: number): GainNode {
  const node = ctx.createGain();
  node.gain.setValueAtTime(0.0001, t);
  node.gain.exponentialRampToValueAtTime(gain, t + attack);
  node.gain.setValueAtTime(gain, t + attack + hold);
  node.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  node.connect(to);
  return node;
}

export interface Tone {
  f: number;
  /** Endfrequenz, zu der der Ton gleitet. */
  slide?: number;
  gain: number;
  hold?: number;
  release: number;
  attack?: number;
  type?: OscillatorType;
  /** Obergrenze des Filters, macht den Klang dumpfer. */
  soft?: number;
  detune?: number;
}

export function tone(out: Out, t: number, { f, slide, gain, hold = 0, release, attack = 0.003, type = 'triangle', soft, detune = 0 }: Tone) {
  const { ctx } = out;
  const end = t + attack + hold + release;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(f, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, end);
  let target: AudioNode = envelope(out, t, gain, attack, hold, release);
  if (soft) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = soft;
    filter.connect(target); target = filter;
  }
  osc.connect(target);
  osc.start(t); osc.stop(end + 0.01);
}

export interface Hiss { f: number; slide?: number; q?: number; gain: number; attack?: number; release: number; type?: BiquadFilterType }

/** Gefiltertes Rauschen: Anschlag, Wischen, Besen. */
export function hiss(out: Out, t: number, { f, slide, q = 1, gain, attack = 0.002, release, type = 'bandpass' }: Hiss) {
  const { ctx } = out;
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx); source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, t);
  if (slide) filter.frequency.exponentialRampToValueAtTime(slide, t + attack + release);
  source.connect(filter).connect(envelope(out, t, gain, attack, 0, release));
  source.start(t, (t * 7.3) % 0.9); source.stop(t + attack + release + 0.01);
}

export const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
