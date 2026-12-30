import type { Hand } from '@schocken/engine';
import { hiss, pitch, tone, type Out } from './synth.ts';

/** Kleine Abweichungen, damit nicht jeder Wurf gleich klingt. Folge statt echtem Zufall, es ist nur Schmuck. */
let step = 0;
const vary = (span: number) => { step = (step + 0.618034) % 1; return 1 + (step - 0.5) * 2 * span; };

/** Ein Würfel trifft auf Holz. */
function knock(out: Out, t: number, gain: number, dull = false) {
  const v = vary(0.18);
  hiss(out, t, { f: (dull ? 1300 : 3000) * v, q: 2.5, gain: gain * 1.6, release: 0.022 });
  tone(out, t, { f: (dull ? 420 : 980) * v, slide: (dull ? 300 : 760) * v, gain: gain * 0.6, release: dull ? 0.04 : 0.05 });
  tone(out, t, { f: 210 * v, slide: 130, gain: gain * 0.7, release: 0.06, type: 'sine' });
}

const melody = (out: Out, t: number, notes: readonly number[], gap: number, gain: number, last = 0.35) => notes.forEach((n, i) => {
  const release = i === notes.length - 1 ? last : gap * 1.3;
  tone(out, t + i * gap, { f: pitch(n), gain, release, type: 'square', soft: 2600 });
  tone(out, t + i * gap, { f: pitch(n), gain: gain * 1.2, release });
});

const chord = (out: Out, t: number, notes: readonly number[], gain: number, hold: number, release: number) => notes.forEach((n, i) => {
  tone(out, t, { f: pitch(n), gain, attack: 0.012, hold, release, type: 'sawtooth', soft: 2000, detune: i % 2 ? 5 : -5 });
});

/** Kneipenglocke über der Theke. */
const bell = (out: Out, t: number, gain: number) => {
  for (const [ratio, part, release] of [[1, 1, 1.5], [2.01, 0.6, 1.1], [2.76, 0.45, 0.7], [5.4, 0.25, 0.3]] as const) {
    tone(out, t, { f: 880 * ratio, gain: gain * part, release, type: 'sine', attack: 0.002 });
  }
  hiss(out, t, { f: 5000, gain: gain * 0.6, release: 0.02 });
};

const thud = (out: Out, t: number, gain: number) => {
  tone(out, t, { f: 150, slide: 52, gain, release: 0.18, type: 'sine' });
  hiss(out, t, { f: 520, q: 0.7, gain: gain * 0.9, release: 0.07, type: 'lowpass' });
};

/** Alle Effekte. Jeder zeichnet sich ab `t` in den Ausgang ein. */
export const SOUNDS = {
  tap: (o: Out, t: number) => tone(o, t, { f: 340, slide: 230, gain: 0.13, release: 0.05, type: 'square', soft: 1500 }),
  tick: (o: Out, t: number) => tone(o, t, { f: 620, gain: 0.09, release: 0.03, type: 'square', soft: 1800 }),
  /** Würfel zum Beiseitelegen antippen und wieder abwählen. */
  pick: (o: Out, t: number) => { knock(o, t, 0.12); tone(o, t + 0.02, { f: 520, slide: 780, gain: 0.12, release: 0.08 }); },
  drop: (o: Out, t: number) => { knock(o, t, 0.1, true); tone(o, t + 0.02, { f: 700, slide: 460, gain: 0.1, release: 0.08 }); },
  slide: (o: Out, t: number) => hiss(o, t, { f: 700, slide: 1300, q: 1.2, gain: 0.34, attack: 0.08, release: 0.26 }),
  /** Würfel klappern im Lederbecher. */
  shake: (o: Out, t: number) => { for (let i = 0; i < 9; i++) knock(o, t + i * 0.045 * vary(0.12), 0.13 + (i % 3) * 0.04, true); },
  /** Der Becher landet auf dem Tisch und bleibt stehen. */
  slam: (o: Out, t: number) => { thud(o, t, 0.5); knock(o, t + 0.015, 0.16, true); knock(o, t + 0.05, 0.08, true); },
  lift: (o: Out, t: number) => hiss(o, t, { f: 500, slide: 1900, q: 0.9, gain: 0.32, attack: 0.09, release: 0.14 }),
  /** Ein Würfel fällt und springt aus. Je Würfel einmal. */
  die: (o: Out, t: number) => { let at = t; for (const [gain, gap] of [[0.3, 0.085], [0.17, 0.055], [0.09, 0.035], [0.05, 0]] as const) { knock(o, at, gain); at += gap * vary(0.2); } },
  flip: (o: Out, t: number) => melody(o, t, [72, 76, 79, 84], 0.06, 0.09),
  stay: (o: Out, t: number) => { knock(o, t, 0.2, true); tone(o, t, { f: 262, slide: 196, gain: 0.14, release: 0.14 }); },
  chip: (o: Out, t: number) => {
    const v = vary(0.05);
    hiss(o, t, { f: 4200, q: 2, gain: 0.16, release: 0.014 });
    tone(o, t, { f: 2050 * v, gain: 0.1, release: 0.07 }); tone(o, t, { f: 3170 * v, gain: 0.06, release: 0.05 });
    tone(o, t + 0.035, { f: 1800 * v, gain: 0.05, release: 0.05 });
  },
  coin: (o: Out, t: number) => { tone(o, t, { f: 988, gain: 0.1, hold: 0.05, release: 0.03, type: 'square', soft: 4000 }); tone(o, t + 0.08, { f: 1319, gain: 0.1, hold: 0.05, release: 0.3, type: 'square', soft: 4000 }); },
  /** Wurfstop: Faust auf den Tisch, dann ein Signal. */
  stop: (o: Out, t: number) => { thud(o, t + 0.12, 0.7); chord(o, t + 0.16, [55, 62, 67], 0.07, 0.1, 0.08); chord(o, t + 0.4, [60, 67, 72, 76], 0.08, 0.35, 0.4); },
  lose: (o: Out, t: number) => [67, 65, 62].forEach((n, i) => tone(o, t + i * 0.17, { f: pitch(n), slide: pitch(n - (i === 2 ? 4 : 0.5)), gain: 0.12, hold: 0.04, release: i === 2 ? 0.45 : 0.12, type: 'sawtooth', soft: 1100 })),
  bell: (o: Out, t: number) => { bell(o, t, 0.16); bell(o, t + 0.32, 0.16); },
  finale: (o: Out, t: number) => {
    bell(o, t, 0.13);
    [[0.3, [65, 69, 72]], [0.52, [65, 69, 72]], [0.66, [67, 70, 74]], [0.92, [69, 72, 77]]].forEach(([at, notes], i) => chord(o, t + (at as number), notes as number[], 0.07, i === 3 ? 0.7 : 0.08, i === 3 ? 0.6 : 0.06));
  },
  'hand-strasse': (o: Out, t: number) => melody(o, t, [72, 74, 76], 0.08, 0.07),
  'hand-general': (o: Out, t: number) => melody(o, t, [69, 69, 69, 74], 0.09, 0.08),
  'hand-schock': (o: Out, t: number) => melody(o, t, [65, 69, 72, 77], 0.09, 0.09, 0.45),
  'hand-jule': (o: Out, t: number) => { melody(o, t, [72, 77, 81, 79, 84], 0.085, 0.09, 0.55); tone(o, t + 0.34, { f: pitch(96), gain: 0.05, release: 0.5, type: 'sine' }); },
  'hand-schock-aus': (o: Out, t: number) => {
    thud(o, t, 0.6);
    melody(o, t + 0.02, [65, 69, 72, 77, 81, 84], 0.075, 0.09, 0.5);
    chord(o, t + 0.5, [65, 72, 77, 81], 0.07, 0.6, 0.6); bell(o, t + 0.5, 0.12);
  },
} as const;

export type SoundName = keyof typeof SOUNDS;
/** Eine Hausnummer bleibt still, wie bei den Funken. */
export const handSound = (kind: Hand['kind']): SoundName | null => (kind === 'hausnummer' ? null : `hand-${kind}`);
/** Bei diesen Klängen tritt die Musik kurz zurück. */
export const LOUD: Partial<Record<SoundName, number>> = { stop: 1.3, bell: 1.6, finale: 2.6, 'hand-jule': 1, 'hand-schock-aus': 1.8 };
