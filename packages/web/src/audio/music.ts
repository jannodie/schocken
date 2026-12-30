import { hiss, pitch, tone, type Out } from './synth.ts';

/**
 * Hintergrundmusik: ein gemütlicher Swing in F-Dur, 32 Takte in der Form AABA, eigens für das Spiel geschrieben.
 * Erst spielt das Klavier, dann das Akkordeon, dann bleibt eine halbe Strophe lang nur die Begleitung.
 */
export const BEAT = 60 / 96;
export const BAR = 4 * BEAT;

type Chord = readonly [root: number, ...tones: number[]];
const CHORDS = {
  F: [41, 57, 60, 65], D7: [38, 57, 60, 66], Gm: [43, 58, 62, 67], C7: [36, 58, 60, 64], Bb: [46, 58, 62, 65], G7: [43, 59, 62, 65],
} satisfies Record<string, Chord>;
type ChordName = keyof typeof CHORDS;
/** Ton im Takt: Achtel (0 bis 7), Tonhöhe, Länge in Achteln. */
type Note = readonly [at: number, midi: number, long: number];
interface Bar { chords: readonly [ChordName, ChordName?]; notes: readonly Note[] }

const A = (end: readonly Bar[]): readonly Bar[] => [
  { chords: ['F'], notes: [[0, 69, 2], [2, 72, 1], [3, 74, 2], [5, 72, 1], [6, 69, 2]] },
  { chords: ['D7'], notes: [[0, 66, 2], [2, 69, 1], [3, 72, 2], [5, 69, 1], [6, 66, 2]] },
  { chords: ['Gm'], notes: [[0, 67, 3], [3, 70, 1], [4, 74, 4]] },
  { chords: ['C7'], notes: [[0, 72, 2], [2, 70, 1], [3, 67, 2], [5, 64, 3]] },
  { chords: ['F'], notes: [[0, 69, 2], [2, 72, 1], [3, 74, 2], [5, 72, 1], [6, 77, 2]] },
  { chords: ['D7'], notes: [[0, 78, 2], [2, 74, 1], [3, 72, 2], [5, 69, 3]] },
  ...end,
];
const TURN = A([
  { chords: ['Gm', 'C7'], notes: [[0, 70, 2], [2, 74, 1], [3, 70, 1], [4, 64, 1], [5, 67, 1], [6, 70, 2]] },
  { chords: ['F', 'C7'], notes: [[0, 69, 2], [2, 65, 3]] },
]);
const CLOSE = A([
  { chords: ['Gm', 'C7'], notes: [[0, 74, 2], [2, 70, 1], [3, 67, 1], [4, 70, 1], [5, 67, 1], [6, 64, 2]] },
  { chords: ['F'], notes: [[0, 65, 5]] },
]);
const B: readonly Bar[] = [
  { chords: ['Bb'], notes: [[0, 74, 3], [3, 77, 1], [4, 74, 3], [7, 70, 1]] },
  { chords: ['Bb'], notes: [[0, 74, 2], [2, 72, 1], [3, 70, 5]] },
  { chords: ['F'], notes: [[0, 72, 3], [3, 69, 1], [4, 72, 3], [7, 65, 1]] },
  { chords: ['F'], notes: [[0, 69, 6]] },
  { chords: ['G7'], notes: [[0, 71, 3], [3, 74, 1], [4, 77, 3], [7, 74, 1]] },
  { chords: ['G7'], notes: [[0, 71, 2], [2, 69, 1], [3, 67, 5]] },
  { chords: ['C7'], notes: [[0, 72, 2], [2, 76, 1], [3, 79, 2], [5, 76, 1], [6, 72, 2]] },
  { chords: ['C7'], notes: [[0, 70, 2], [2, 67, 1], [3, 64, 2], [5, 60, 3]] },
];
export const CHORUS: readonly Bar[] = [...TURN, ...CLOSE, ...B, ...CLOSE];
export const chordTones = (name: ChordName) => CHORDS[name].map((n) => n % 12);

type Lead = 'piano' | 'accordion' | null;
/** Der ganze Ablauf, danach geht es von vorn los. */
export const SONG: readonly { bar: Bar; lead: Lead }[] = [
  ...CHORUS.map((bar) => ({ bar, lead: 'piano' as const })),
  ...CHORUS.map((bar) => ({ bar, lead: 'accordion' as const })),
  ...CLOSE.map((bar) => ({ bar, lead: null })), ...TURN.map((bar) => ({ bar, lead: null })),
];

/** Geswingte Achtel: Die zweite kommt etwas später. */
const swing = (at: number) => (Math.floor(at / 2) + (at % 2 ? 0.63 : 0)) * BEAT;

function lead(out: Out, t: number, kind: Exclude<Lead, null>, midi: number, length: number) {
  const f = pitch(midi);
  if (kind === 'piano') {
    const release = Math.min(1.1, length * 1.4 + 0.15);
    tone(out, t, { f, gain: 0.15, release, soft: 3200 });
    tone(out, t, { f, gain: 0.045, release: release * 0.6, type: 'square', soft: 1800 });
    tone(out, t, { f: f * 2, gain: 0.03, release: release * 0.4 });
  } else {
    for (const detune of [-8, 7]) tone(out, t, { f, gain: 0.05, attack: 0.045, hold: Math.max(0.02, length * 0.8 - 0.06), release: 0.12, type: 'sawtooth', soft: 1700, detune });
  }
}

/** Trägt Takt `index` des Stücks ab `t` ein. */
export function playBar(out: Out, t: number, index: number) {
  const { bar, lead: kind } = SONG[index % SONG.length]!;
  const [first, second = first] = bar.chords;
  const [now, later] = [CHORDS[first], CHORDS[second]];
  const next = CHORDS[SONG[(index + 1) % SONG.length]!.bar.chords[0]];
  // Kontrabass: Grundton, Quinte, und am Ende ein Schritt zum nächsten Akkord
  const line = first === second ? [now[0], now[0] + 12, now[0] + 7, next[0] + (next[0] > now[0] ? -1 : 1)] : [now[0], now[0] + 7, later[0], next[0] - 1];
  line.forEach((midi, beat) => tone(out, t + beat * BEAT, { f: pitch(midi), gain: beat % 2 ? 0.2 : 0.27, attack: 0.008, release: 0.42, soft: 700 }));
  for (const beat of [1, 3]) {
    const at = t + beat * BEAT;
    for (const midi of (beat < 2 ? now : later).slice(1)) tone(out, at, { f: pitch(midi), gain: 0.05, attack: 0.006, release: 0.2, soft: 1500 });
    hiss(out, at, { f: 2600, q: 0.5, gain: 0.035, attack: 0.012, release: 0.11 });
    hiss(out, t + swing(beat * 2 + 1), { f: 7000, gain: 0.022, release: 0.04, type: 'highpass' });
  }
  for (const beat of [0, 2]) hiss(out, t + beat * BEAT, { f: 7000, gain: 0.022, release: 0.06, type: 'highpass' });
  if (kind) for (const [at, midi, long] of bar.notes) lead(out, t + swing(at), kind, midi, (long * BEAT) / 2);
}
