import { createRng, currentTurn, type Rng } from '@schocken/engine';
import { describe, expect, it } from 'vitest';
import { parseVolume } from '../src/audio/audio.ts';
import { resultCues, tableCues } from '../src/audio/cues.ts';
import { chordTones, CHORUS, SONG } from '../src/audio/music.ts';
import { act, leaveOpening, newSession, toggleKeep, type Session } from '../src/session.ts';

/** Würfel in fester Reihenfolge, danach lauter Zweien. */
const dice = (...faces: number[]): Rng => () => ((faces.shift() ?? 2) - 0.5) / 6;
const begin = () => leaveOpening(newSession(['Anna', 'Ben'], {}, createRng(1)));
const names = (before: Session, after: Session) => tableCues(before, after).map((c) => c.name);

describe('Klänge am Tisch', () => {
  it('würfelt offen mit drei Würfeln und feiert erst danach die Hand', () => {
    const start = begin();
    const cues = tableCues(start, act(start, { type: 'roll-all' }, dice(1, 1, 1, 1, 1, 1)));
    expect(cues.filter((c) => c.name === 'die')).toHaveLength(3);
    const sting = cues.find((c) => c.name === 'hand-schock-aus')!;
    expect(sting.wait).toBeGreaterThan(Math.max(...cues.filter((c) => c.name === 'die').map((c) => c.wait)));
  });

  it('verrät einen verdeckten Wurf nicht: Schock aus klingt wie jede Hausnummer', () => {
    const hidden = (...last: number[]) => {
      let s = act(begin(), { type: 'roll-all' }, dice(2, 3, 5, 2, 3, 5));
      s = act(s, { type: 'roll' }, dice(2, 3, 5));
      const after = act(s, { type: 'roll' }, dice(...last));
      expect(after.game.half.round.turns[0]!.covered).toBe(true);
      return names(s, after);
    };
    expect(hidden(1, 1, 1)).toEqual(hidden(6, 5, 3));
    expect(hidden(1, 1, 1)).toEqual(['shake', 'slam']);
  });

  it('unterscheidet Beiseitelegen, Umdrehen, Stehenlassen und Wurfstop', () => {
    const rolled = act(begin(), { type: 'roll-all' }, dice(6, 6, 2, 6, 6, 2));
    const kept = toggleKeep(rolled, 2);
    expect(names(rolled, kept)).toEqual(['pick']);
    expect(names(kept, toggleKeep(kept, 2))).toEqual(['drop']);
    expect(names(rolled, act(rolled, { type: 'flip' }, dice()))).toEqual(['flip']);
    expect(names(kept, act(kept, { type: 'roll', keep: [2] }, dice(3, 4)))).toContain('slide');
    const stopped = act(rolled, { type: 'stay' }, dice());
    expect(names(rolled, stopped)).toEqual(['stop']);
  });

  it('klimpert im Ergebnis einmal je Chip', () => {
    const rng = createRng(4);
    let s = begin();
    while (!s.recap) {
      const { phase } = s.game.half.round;
      s = act(s, { type: phase === 'first-roll' ? 'roll-all' : phase === 'reveal' ? 'reveal' : currentTurn(s.game.half.round).throws < 2 ? 'roll' : 'stay' }, rng);
    }
    const { recap } = s;
    const gained = recap.chips.byPlayer[recap.result.loser]! - recap.chipsBefore.byPlayer[recap.result.loser]!;
    expect(gained).toBeGreaterThan(0);
    expect(resultCues(s, false).filter((c) => c.name === 'chip')).toHaveLength(gained);
    expect(resultCues(s, true).at(-1)!.name).toBe('coin');
  });
});

describe('Musik', () => {
  it('hat 32 Takte, in denen sich keine Melodietöne überlappen', () => {
    expect(CHORUS).toHaveLength(32);
    expect(SONG).toHaveLength(80);
    for (const { notes } of CHORUS) {
      let free = 0;
      for (const [at, , long] of notes) { expect(at).toBeGreaterThanOrEqual(free); free = at + long; }
      expect(free).toBeLessThanOrEqual(8);
    }
  });

  it('beginnt jeden Takt mit einem Ton des Akkords', () => {
    for (const { chords, notes } of CHORUS) expect(chordTones(chords[0])).toContain(notes[0]![1] % 12);
  });
});

it('liest gespeicherte Lautstärken und fängt Unsinn ab', () => {
  expect(parseVolume(null)).toEqual({ music: 4, effects: 7, muted: false });
  expect(parseVolume('{"music":0,"effects":10,"muted":true}')).toEqual({ music: 0, effects: 10, muted: true });
  expect(parseVolume('{"music":99,"effects":"laut"}')).toEqual({ music: 4, effects: 7, muted: false });
  expect(parseVolume('kaputt')).toEqual({ music: 4, effects: 7, muted: false });
});
