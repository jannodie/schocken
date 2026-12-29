import { describe, expect, it } from 'vitest';
import {
  activePlayers, advanceStage, createConfig, createGame, createRng, finishRound,
  play, playerToAct, rollOpening, RuleError, startHalf, type Game, type Half, type Hand, type PlayerId,
} from '../src/index.ts';
import { fixedDice, hands, shown } from './helpers.ts';
import { simulateGame } from './simulate.ts';

const config = createConfig();

/** Setzt Chipstand und aufgedeckte Hände der laufenden Runde und wertet sie aus. */
function settleWith(half: Half, pot: number, byPlayer: Record<PlayerId, number>, show: [PlayerId, Hand][]) {
  const revealed = show.map(([p, h]) => shown(p, h));
  return finishRound(
    { ...half, chips: { pot, byPlayer }, round: { ...half.round, phase: 'done', order: show.map(([p]) => p), revealed } },
    config,
  );
}

/** Beendet den laufenden Abschnitt mit dem angegebenen Verlierer. */
const endStage = (game: Game, loser: PlayerId): Game =>
  advanceStage({ ...game, half: { ...game.half, loser } });

describe('Spielbeginn', () => {
  it('die höchste Hausnummer beginnt', () => {
    // A: 5-5-4, B: 1-6-2 (621), C: 1-1-1
    const game = createGame(['A', 'B', 'C'], fixedDice(5, 5, 4, 1, 6, 2, 1, 1, 1));
    expect(playerToAct(game)).toBe('B');
    expect(game.half.round.order).toEqual(['B', 'C', 'A']);
    expect(game.half.chips).toEqual({ pot: 13, byPlayer: { A: 0, B: 0, C: 0 } });
  });

  it('bei gleicher höchster Hausnummer würfeln nur die Gleichen erneut', () => {
    // A 321, B 651, C 651 -> Stechen B 421, C 421 -> Stechen B 221, C 654
    const { starter, opening } = rollOpening(['A', 'B', 'C'], fixedDice(
      1, 2, 3, 6, 5, 1, 1, 5, 6,
      1, 2, 4, 4, 2, 1,
      2, 2, 1, 6, 5, 4,
    ));
    expect(starter).toBe('C');
    expect(opening.map((rolls) => rolls.map((r) => r.player))).toEqual([['A', 'B', 'C'], ['B', 'C'], ['B', 'C']]);
  });

  it('verlangt 2 bis 10 verschiedene Spieler', () => {
    const rng = createRng(1);
    expect(() => createGame(['A'], rng)).toThrow(RuleError);
    expect(() => createGame(['A', 'A'], rng)).toThrow(RuleError);
    expect(() => createGame(Array.from({ length: 11 }, (_, i) => `${i}`), rng)).toThrow(RuleError);
  });
});

describe('Halbzeit', () => {
  const half = startHalf(['A', 'B', 'C'], 'A', config);

  it('endet genau dann, wenn eine Person alle Chips hat', () => {
    const twelve = settleWith(half, 0, { A: 3, B: 10, C: 0 }, [['A', hands.strasse(4)], ['B', hands.haus(221)]]);
    expect(twelve.chips.byPlayer).toEqual({ A: 1, B: 12, C: 0 });
    expect(twelve.loser).toBeNull();

    const all = settleWith(half, 0, { A: 2, B: 11, C: 0 }, [['A', hands.strasse(4)], ['B', hands.haus(221)]]);
    expect(all.chips.byPlayer).toEqual({ A: 0, B: 13, C: 0 });
    expect(all.loser).toBe('B');
  });

  it('Schock aus beendet die Halbzeit sofort für den Verlierer der Runde', () => {
    const end = settleWith(half, 13, { A: 0, B: 0, C: 0 },
      [['A', hands.schockAus], ['B', hands.haus(653)], ['C', hands.haus(221)]]);
    expect(end.loser).toBe('C');
  });

  it('auch wer selbst mit Schock aus verliert, verliert die Halbzeit', () => {
    const end = settleWith(half, 13, { A: 0, B: 0 }, [['A', hands.schockAus], ['B', hands.schockAus]]);
    expect(end.loser).toBe('B');
  });

  it('der Verlierer der Runde beginnt die nächste', () => {
    const next = settleWith(half, 13, { A: 0, B: 0, C: 0 },
      [['A', hands.jule], ['B', hands.haus(653)], ['C', hands.haus(221)]]);
    expect(next.round.order).toEqual(['C', 'A', 'B']);
  });

  it('ohne Chips scheidet man erst aus, wenn die Mitte leer ist', () => {
    expect(activePlayers(['A', 'B', 'C'], { pot: 1, byPlayer: { A: 0, B: 12, C: 0 } })).toEqual(['A', 'B', 'C']);
    const next = settleWith(half, 1, { A: 0, B: 5, C: 7 },
      [['A', hands.haus(653)], ['B', hands.haus(652)], ['C', hands.haus(221)]]);
    expect(next.round.order).toEqual(['C', 'B']);
  });
});

describe('Halbzeiten, Finale und Spielende', () => {
  const start = createGame(['A', 'B', 'C', 'D'], createRng(1));

  it('Verlierer der 1. Halbzeit beginnt die 2. mit vollem Stapel und bekommt den Halbzeit-Chip', () => {
    const second = endStage(start, 'C');
    expect(second).toMatchObject({ stage: 'half-2', halfChipHolder: 'C', loser: null });
    expect(playerToAct(second)).toBe('C');
    expect(second.half.chips).toEqual({ pot: 13, byPlayer: { A: 0, B: 0, C: 0, D: 0 } });
  });

  it('beide Halbzeiten verloren: direkt Spielende ohne Finale', () => {
    const end = endStage(endStage(start, 'C'), 'C');
    expect(end).toMatchObject({ stage: 'half-2', loser: 'C' });
    expect(playerToAct(end)).toBeNull();
    expect(() => play(end, 'C', { type: 'roll-all' }, createRng(1))).toThrow(RuleError);
  });

  it('Finale: alle Chips, nur die beiden Verlierer, Verlierer der 2. Halbzeit beginnt', () => {
    const final = endStage(endStage(start, 'B'), 'D');
    expect(final).toMatchObject({ stage: 'final', loser: null });
    expect(final.half.chips).toEqual({ pot: 13, byPlayer: { B: 0, D: 0 } });
    expect(final.half.round.order).toEqual(['D', 'B']);
  });

  it('der Verlierer des Finales verliert das Spiel', () => {
    const end = endStage(endStage(endStage(start, 'B'), 'D'), 'B');
    expect(end.loser).toBe('B');
    expect(end.finished).toHaveLength(3);
  });

  it('nur der Spieler am Zug darf handeln', () => {
    const other = start.players.find((p) => p !== playerToAct(start))!;
    expect(() => play(start, other, { type: 'roll-all' }, createRng(1))).toThrow(RuleError);
  });

  it('verändert den alten Zustand nicht', () => {
    const before = structuredClone(start);
    play(start, playerToAct(start)!, { type: 'roll-all' }, createRng(2));
    expect(start).toEqual(before);
  });
});

describe('Reproduzierbarkeit', () => {
  it('gleicher Seed ergibt dasselbe Spiel, anderer Seed ein anderes', () => {
    expect(simulateGame(42)).toEqual(simulateGame(42));
    expect(simulateGame(42).game).not.toEqual(simulateGame(43).game);
  });
});
