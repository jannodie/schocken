import {
  createGame, createRng, currentTurn, play, playerToAct, recognizeHand,
  type Dice, type Game, type Turn,
} from '@schocken/engine';
import { describe, expect, it } from 'vitest';
import { chooseAction, LEVELS } from '../src/index.ts';
import { cupValues, HANDS, handOf, rivalSpread, rollOptions, scoreOf, triples } from '../src/odds.ts';
import { tableView } from '../src/view.ts';
import { duel, playGame } from './tournament.ts';

/** Setzt den Zug des Startspielers nach dem gemeinsamen 1. Wurf auf bestimmte Würfel. */
function withDice(dice: Dice, rival: Partial<Turn> = {}): Game {
  const rng = createRng(1);
  let game = createGame(['a', 'b'], rng);
  game = play(game, playerToAct(game)!, { type: 'roll-all' }, rng);
  const { round } = game.half;
  const turns = round.turns.map((t, i) => (i === round.current ? { ...t, dice } : { ...t, ...rival }));
  return { ...game, half: { ...game.half, round: { ...round, turns } } };
}

describe('Stärke der Stufen, je 1.000 Partien', () => {
  it('schwer schlägt leicht deutlich', () => {
    expect(duel('schwer', 'leicht', 1000)).toBeGreaterThan(0.85);
  }, 60_000);
  it('mittel liegt messbar dazwischen', () => {
    expect(duel('mittel', 'leicht', 1000)).toBeGreaterThan(0.8);
    expect(duel('schwer', 'mittel', 1000)).toBeGreaterThan(0.52);
  }, 60_000);
});

describe('Regeln', () => {
  it('jede Stufe spielt mit allen Einstellungen nur erlaubte Züge', () => {
    // Die Engine wirft bei jedem Regelverstoß einen Fehler.
    for (let seed = 1; seed <= 240; seed++) {
      const seats = Array.from({ length: 2 + (seed % 9) }, (_, i) => LEVELS[(i + seed) % 3]!);
      playGame(seats, seed, {
        gapRule: seed % 2 ? 'fill-up' : 'middle-only', starterLock: seed % 3 > 0,
        allowFlipSixes: seed % 5 > 0, maxThrows: 1 + (seed % 4),
      });
    }
  }, 60_000);

  it('schaut nicht unter fremde Becher', () => {
    const hidden = { done: true, covered: true, throws: 3, aside: [true, false, false] as const };
    const a = withDice([4, 2, 1], { ...hidden, dice: [1, 1, 1] });
    const b = withDice([4, 2, 1], { ...hidden, dice: [1, 6, 3] });
    // Der Gegner war noch nicht dran, bei ihm ist gar nichts zu sehen.
    expect(tableView(a).rivals[0]!.dice).toEqual([null, null, null]);
    expect(tableView(a)).toEqual(tableView(b));
    for (const level of LEVELS) expect(chooseAction(a, level, createRng(5))).toEqual(chooseAction(b, level, createRng(5)));
  });
});

describe('Entscheidungen', () => {
  it('lässt Schock aus auf jeder Stufe liegen', () => {
    for (const level of LEVELS) expect(chooseAction(withDice([1, 1, 1]), level, createRng(2)).type).toBe('stay');
  });
  it('mittel und schwer drehen zwei Sechsen um', () => {
    for (const level of ['mittel', 'schwer'] as const) expect(chooseAction(withDice([6, 6, 2]), level, createRng(2)).type).toBe('flip');
  });
  it('schwer nutzt den Wurfstop mit einer starken Hand', () => {
    expect(chooseAction(withDice([1, 2, 4], { dice: [2, 3, 5] }), 'schwer', createRng(2)).type).toBe('stay');
  });
});

describe('Wahrscheinlichkeiten', () => {
  const none = [false, false, false];
  it('trifft bekannte Werte für einen Wurf', () => {
    const top = HANDS.length - 1;
    expect(HANDS[top]).toEqual(recognizeHand([1, 1, 1], true));
    const values = cupValues((hand) => (hand === top ? 1 : 0), 2, 3, true)[3]!;
    const chance = (dice: Dice, aside: boolean[]) => {
      const same = rollOptions(dice, aside, null, false).find((o) => o.keep.length === 0)!;
      return values[same.cup]!;
    };
    expect(chance([2, 3, 5], none)).toBeCloseTo(1 / 216);
    expect(chance([1, 3, 5], [true, false, false])).toBeCloseTo(1 / 36);
    expect(chance([1, 1, 5], [true, true, false])).toBeCloseTo(1 / 6);
  });
  it('Verteilungen summieren sich zu 1', () => {
    for (const dice of triples) {
      const spread = rivalSpread({ dice, aside: none, throws: 1, maxThrows: 3, mustReroll: null, done: false }, true);
      expect(spread.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    }
    const covered = rivalSpread({ dice: [1, 1, null], aside: [true, true, false], throws: 3, maxThrows: 3, mustReroll: null, done: true }, true);
    expect(covered[scoreOf(handOf([1, 1, 1], false), 3)]).toBeCloseTo(1 / 6);
  });
  it('kennt dieselben Umdreh-Züge wie die Engine', () => {
    const game = withDice([6, 2, 6]);
    const flipped = play(game, playerToAct(game)!, { type: 'flip' }, createRng(1));
    const turn = currentTurn(flipped.half.round);
    const direct = rollOptions(turn.dice!, turn.aside, turn.mustReroll, false).map((o) => o.cup);
    const viaFlip = rollOptions([6, 2, 6], none, null, true).filter((o) => o.flip).map((o) => o.cup);
    expect(viaFlip).toEqual(direct);
  });
});
