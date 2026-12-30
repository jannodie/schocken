import { describe, expect, it } from 'vitest';
import {
  canStop, createConfig, currentPlayer, currentTurn, playRound, RuleError, settleRound, startRound, tableDice,
  type Action, type Die, type Round,
} from '../src/index.ts';
import { fixedDice, hands } from './helpers.ts';

const config = createConfig();
const all: Action = { type: 'roll-all' };
const roll: Action = { type: 'roll' };
const flip: Action = { type: 'flip' };
const stay: Action = { type: 'stay' };
const reveal: Action = { type: 'reveal' };

/** Führt Aktionen aus; `dice` sind alle dabei fallenden Würfel. */
const run = (round: Round, actions: Action[], dice: Die[], c = config) => {
  const rng = fixedDice(...dice);
  return actions.reduce((r, a) => playRound(r, a, c, rng), round);
};
const start = (...order: string[]) => startRound(order, config);
/** Gemeinsamer 1. Wurf von A, B und C. */
const opened = () => run(start('A', 'B', 'C'), [all], [2, 2, 3, 4, 4, 5, 6, 6, 1]);
const junk: Die[] = [2, 2, 3];

describe('Rundenablauf', () => {
  it('alle würfeln den 1. Wurf gemeinsam', () => {
    const round = opened();
    expect(round.turns.map((t) => t.dice)).toEqual([[2, 2, 3], [4, 4, 5], [6, 6, 1]]);
    expect(round.turns.every((t) => t.throws === 1)).toBe(true);
    expect(currentPlayer(round)).toBe('A');
  });

  it('danach macht reihum jeder seinen 2. und 3. Wurf', () => {
    let round = opened();
    for (const player of ['A', 'B', 'C']) {
      for (let i = 0; i < 2; i++) {
        expect(round.phase).toBe('throws');
        expect(currentPlayer(round)).toBe(player);
        round = run(round, [roll], junk);
      }
    }
    expect(round.phase).toBe('reveal');
    expect(round.turns.map((t) => t.throws)).toEqual([3, 3, 3]);
  });

  it('aufgedeckt wird erst, wenn alle fertig sind, und zwar reihum', () => {
    const waiting = run(opened(), [roll, roll, roll, roll], [...junk, ...junk, ...junk, ...junk]);
    expect(waiting.revealed).toEqual([]);
    expect(() => run(waiting, [reveal], [])).toThrow(RuleError);

    let round = run(waiting, [roll, roll], [...junk, ...junk]);
    for (const player of ['A', 'B', 'C']) {
      expect(round.phase).toBe('reveal');
      expect(currentPlayer(round)).toBe(player);
      round = run(round, [reveal], []);
    }
    expect(round.phase).toBe('done');
    expect(currentPlayer(round)).toBeNull();
    expect(round.revealed.map((r) => r.player)).toEqual(['A', 'B', 'C']);
  });

  it('der letzte erlaubte Wurf bleibt verdeckt, frühere Würfe nicht', () => {
    const off = createConfig({ starterLock: false });
    const second = run(opened(), [roll], junk);
    expect(second.turns[0]!.covered).toBe(false);
    const third = run(second, [roll, stay], junk, off);
    // A hat den 3. Wurf gemacht, B nach dem 1. stehen lassen.
    expect(third.turns.map((t) => t.covered)).toEqual([true, false, false]);
  });

  it('wer noch nicht dran war, liegt mit dem 1. Wurf unter dem Becher', () => {
    const round = opened();
    const seen = (r: Round) => r.turns.map((_, i) => tableDice(r, i, false));
    expect(seen(round)).toEqual([[2, 2, 3], [null, null, null], [null, null, null]]);
    const next = run(round, [roll, roll], [...junk, ...junk]);
    expect(seen(next)[1]).toEqual([4, 4, 5]);
    expect(seen(next)[2]).toEqual([null, null, null]);
  });

  it('bei Schock aus spielen alle zu Ende', () => {
    let round = run(start('A', 'B', 'C'), [all], [1, 1, 1, 2, 2, 3, 2, 2, 3]);
    // Ohne Wurfstop, sonst hätten die anderen nur den einen Wurf.
    const off = createConfig({ starterLock: false });
    round = run(round, [stay], [], off);
    expect(round.phase).toBe('throws');
    expect(currentPlayer(round)).toBe('B');
    // B zieht mit Schock aus nach, braucht aber mehr Würfe; C verliert.
    round = run(round, [roll, stay, roll, roll, reveal], [1, 1, 1, ...junk, ...junk], off);
    const { result } = settleRound(round.revealed, { pot: 13, byPlayer: { A: 0, B: 0, C: 0 } }, config);
    expect(result).toMatchObject({ winner: 'A', loser: 'C', schockAus: true });
    expect(round.revealed[1]!.hand).toEqual(hands.schockAus);
  });

  it('weist Aktionen in der falschen Phase ab', () => {
    for (const a of [roll, flip, stay, reveal]) {
      expect(() => run(start('A', 'B'), [a], junk)).toThrow(RuleError);
    }
    expect(() => run(opened(), [all], junk)).toThrow(RuleError);
  });
});

describe('Wurfstop des Startspielers', () => {
  it('Stehenlassen nach dem 1. Wurf führt direkt zum Aufdecken, die anderen bleiben verdeckt', () => {
    const round = run(opened(), [stay], []);
    expect(round.phase).toBe('reveal');
    expect(round.turns.map((t) => t.throws)).toEqual([1, 1, 1]);
    expect(round.turns.map((t) => t.covered)).toEqual([false, true, true]);
    expect(tableDice(round, 2, false)).toEqual([null, null, null]);
    expect(tableDice(round, 2, true)).toEqual([6, 6, 1]);
    // C hatte zwei Sechsen, darf aber nicht mehr umdrehen.
    expect(() => run(round, [flip], [])).toThrow(RuleError);
  });

  it('nach dem 2. Wurf haben alle anderen nur noch einen, und der bleibt verdeckt', () => {
    const stopped = run(opened(), [roll, stay], junk);
    expect(currentPlayer(stopped)).toBe('B');
    expect(currentTurn(stopped).maxThrows).toBe(2);
    const afterB = run(stopped, [roll], junk);
    expect(currentPlayer(afterB)).toBe('C');
    // C darf noch umdrehen, weil ein Wurf übrig ist.
    const afterC = run(afterB, [flip, roll], [5, 5]);
    expect(afterC.phase).toBe('reveal');
    expect(afterC.turns.map((t) => t.throws)).toEqual([2, 2, 2]);
    expect(afterC.turns.map((t) => t.covered)).toEqual([false, true, true]);
  });

  it('gilt nur für den Startspieler', () => {
    expect(canStop(opened(), config)).toBe(true);
    const round = run(opened(), [roll, roll], [...junk, ...junk]);
    expect(canStop(round, config)).toBe(false);
    expect(run(round, [stay], []).turns[2]!.maxThrows).toBe(3);
  });

  it('geht nicht, solange eine Sechs neu gewürfelt werden muss', () => {
    const round = run(start('A', 'B'), [all, flip], [6, 6, 2, ...junk]);
    expect(canStop(round, config)).toBe(false);
    expect(() => run(round, [stay], [])).toThrow(RuleError);
  });

  it('lässt sich im Regelwerk abschalten', () => {
    const off = createConfig({ starterLock: false });
    expect(canStop(opened(), off)).toBe(false);
    expect(run(opened(), [stay], [], off).turns[1]!.maxThrows).toBe(3);
  });
});
