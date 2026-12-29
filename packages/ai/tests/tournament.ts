import { createGame, createRng, play, playerToAct, type Config } from '@schocken/engine';
import { chooseAction, type Level } from '../src/index.ts';

/** Spielt eine Partie und liefert, welcher Platz verloren hat. */
export function playGame(seats: readonly Level[], seed: number, config: Partial<Config> = {}): number {
  const rng = createRng(seed);
  const ids = seats.map((_, i) => `P${i}`);
  let game = createGame(ids, rng, config);
  for (let player = playerToAct(game), moves = 0; player !== null; player = playerToAct(game)) {
    if (++moves > 200_000) throw new Error(`Partie hängt (Seed ${seed})`);
    game = play(game, player, chooseAction(game, seats[ids.indexOf(player)]!, rng), rng);
  }
  return ids.indexOf(game.loser!);
}

/** Anteil der Zweierpartien, die `a` gegen `b` gewinnt. Die Plätze wechseln sich ab. */
export function duel(a: Level, b: Level, games: number, config?: Partial<Config>): number {
  let wins = 0;
  for (let seed = 1; seed <= games; seed++) {
    const first = seed % 2 === 0;
    const loser = playGame(first ? [a, b] : [b, a], seed, config);
    if (loser === (first ? 1 : 0)) wins++;
  }
  return wins / games;
}
