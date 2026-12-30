import { describe, expect, it } from 'vitest';
import {
  canStay, createConfig, createRng, createGame, currentPlayer, currentTurn, play, playerToAct, playRound, settleRound,
  startRound, visibleDice, type Action, type Config, type Die, type Round,
} from '../src/index.ts';
import { fixedDice } from './helpers.ts';

const config = createConfig();
const off = createConfig({ starterLock: false });
const all: Action = { type: 'roll-all' };
const roll: Action = { type: 'roll' };
const stay: Action = { type: 'stay' };
const reveal: Action = { type: 'reveal' };
const junk: Die[] = [2, 2, 3];
const times = (n: number) => Array.from({ length: n }, () => junk).flat();

const run = (round: Round, actions: Action[], dice: Die[] = [], c: Config = config) => {
  const rng = fixedDice(...dice);
  return actions.reduce((r, a) => playRound(r, a, c, rng), round);
};
/** Gemeinsamer 1. Wurf; ohne Angabe würfeln alle dasselbe. */
const opened = (players = ['A', 'B', 'C'], dice: Die[] = times(players.length), c: Config = config) =>
  run(startRound(players, c), [all], dice, c);
const names = (round: Round) => round.revealed.map((r) => r.player);

describe('Offene Hände zählen von selbst', () => {
  it('lassen alle früh stehen, ist die Runde ohne Antippen fertig', () => {
    const round = run(opened(undefined, undefined, off), [stay, stay, stay], [], off);
    expect(round.phase).toBe('done');
    expect(names(round)).toEqual(['A', 'B', 'C']);
    expect(currentPlayer(round)).toBeNull();
  });

  it('die offene Hand vorne wird übersprungen, gewartet wird am ersten vollen Becher', () => {
    // A lässt stehen, B und C machen alle drei Würfe.
    const round = run(opened(undefined, undefined, off), [stay, roll, roll, roll, roll], times(4), off);
    expect(round.phase).toBe('reveal');
    expect(names(round)).toEqual(['A']);
    expect(currentPlayer(round)).toBe('B');
  });

  it('eine offene Hand zwischen zwei Bechern kommt nach dem Antippen von selbst', () => {
    const waiting = run(opened(undefined, undefined, off), [roll, roll, stay, roll, roll], times(4), off);
    expect(names(waiting)).toEqual([]);
    const next = run(waiting, [reveal], [], off);
    expect(names(next)).toEqual(['A', 'B']);
    expect(currentPlayer(next)).toBe('C');
    expect(run(next, [reveal], [], off).phase).toBe('done');
  });

  it('steht am Ende nur ein Becher, beendet ein Tipp die Runde', () => {
    const round = run(opened(undefined, undefined, off), [stay, roll, roll, stay], times(2), off);
    expect(currentPlayer(round)).toBe('B');
    const done = run(round, [reveal], [], off);
    expect(done.phase).toBe('done');
    expect(names(done)).toEqual(['A', 'B', 'C']);
  });

  it.each([1, 2])('nach Wurfstop bei %i zählt der Startspieler von selbst, die anderen decken auf', (at) => {
    let round = opened(['A', 'B', 'C', 'D']);
    if (at === 2) round = run(round, [roll], junk);
    round = run(round, [stay]);
    // Bei Wurfstop 2 machen die anderen noch ihren 2. Wurf.
    if (at === 2) round = run(round, [roll, roll, roll], times(3));
    expect(names(round)).toEqual(['A']);
    let taps = 0;
    for (; round.phase === 'reveal'; taps++) round = run(round, [reveal]);
    expect(taps).toBe(3);
    expect(names(round)).toEqual(['A', 'B', 'C', 'D']);
    expect(round.revealed.every((r) => r.throws === at)).toBe(true);
  });

  it('bei nur einem erlaubten Wurf decken alle selbst auf', () => {
    const one = createConfig({ maxThrows: 1 });
    const round = opened(undefined, undefined, one);
    expect(round.phase).toBe('reveal');
    expect(names(round)).toEqual([]);
    expect(currentPlayer(round)).toBe('A');
  });

  it('beiseitegelegte Würfel machen den Becher darüber nicht offen', () => {
    const round = run(
      opened(['A', 'B'], [1, 1, 3, 2, 2, 3], off),
      [{ type: 'roll', keep: [0, 1] }, roll, stay], [4, 5], off,
    );
    expect(round.phase).toBe('reveal');
    expect(currentPlayer(round)).toBe('A');
    expect(visibleDice(currentTurn(round), false)).toEqual([1, 1, null]);
  });

  it('auch Schock aus muss nicht angetippt werden, wenn er offen liegt', () => {
    const round = run(opened(['A', 'B'], [1, 1, 1, 2, 2, 3], off), [stay, stay], [], off);
    expect(round.phase).toBe('done');
    const { result } = settleRound(round.revealed, { pot: 13, byPlayer: { A: 0, B: 0 } }, off);
    expect(result).toMatchObject({ winner: 'A', loser: 'B', schockAus: true });
  });

  it('bei völligem Gleichstand gewinnt weiter der Platz vorne, ob offen oder angetippt', () => {
    // Wurfstop bei 1: A liegt offen, B und C mit derselben Hand unter dem Becher.
    let round = run(opened(['A', 'B', 'C'], [3, 3, 5, 3, 3, 5, 3, 3, 5]), [stay]);
    round = run(round, [reveal, reveal]);
    const { result } = settleRound(round.revealed, { pot: 13, byPlayer: { A: 0, B: 0, C: 0 } }, config);
    expect(names(round)).toEqual(['A', 'B', 'C']);
    expect(result).toMatchObject({ winner: 'A', loser: 'C' });
  });
});

describe('Aufdecken über viele zufällige Partien', () => {
  it('gewartet wird nur an vollen Bechern, und jede Runde kommt vollständig an', () => {
    let taps = 0;
    let automatic = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = createRng(seed);
      const players = Array.from({ length: 2 + (seed % 9) }, (_, i) => `p${i}`);
      let game = createGame(players, rng, {
        starterLock: seed % 3 > 0, maxThrows: 1 + (seed % 4), allowFlipSixes: seed % 5 > 0,
      });
      for (let step = 0; step < 400 && game.loser === null; step++) {
        const { round } = game.half;
        let action: Action;
        if (round.phase === 'first-roll') action = all;
        else if (round.phase === 'reveal') {
          // Wer antippen muss, hat mindestens einen Würfel unter dem Becher.
          expect(visibleDice(currentTurn(round), false)).toContain(null);
          expect(names(round)).toEqual(round.order.slice(0, round.current));
          action = reveal;
          taps++;
        } else action = canStay(currentTurn(round)) && rng() < 0.45 ? stay : roll;
        const before = round.revealed.length;
        game = play(game, playerToAct(game)!, action, rng);
        automatic += Math.max(0, game.half.round.revealed.length - before - (action === reveal ? 1 : 0));
      }
      for (const half of [...game.finished, game.half]) {
        for (const result of half.results) {
          expect(new Set(result.ranking.map((r) => r.player)).size).toBe(result.ranking.length);
        }
      }
    }
    expect(taps).toBeGreaterThan(500);
    expect(automatic).toBeGreaterThan(500);
  }, 60_000);
});
