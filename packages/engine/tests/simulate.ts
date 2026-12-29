import {
  canFlip, canStay, canStop, createGame, createRng, currentTurn, play, playerToAct,
  type Action, type DieIndex, type Game, type Rng, type Turn,
} from '../src/index.ts';

/** Mehr Runden als hier darf kein Abschnitt brauchen; sonst gilt er als hängengeblieben. */
export const MAX_ROUNDS = 5000;

const INDICES = [0, 1, 2] as const;

/** Beliebiger regelkonformer Zug während der eigenen Würfe. */
function randomAction(turn: Turn, mayStop: boolean, rng: Rng): Action {
  if (canFlip(turn) && rng() < 0.5) return { type: 'flip' };
  if (mayStop && rng() < 0.2) return { type: 'stop' };
  if (canStay(turn) && rng() < 0.3) return { type: 'stay' };
  const free = INDICES.filter((i) => !turn.aside[i] && i !== turn.mustReroll);
  const keep: DieIndex[] = free.filter(() => rng() < 0.5);
  // Mindestens ein Würfel muss in den Becher.
  if (turn.mustReroll === null && keep.length === free.length) keep.pop();
  return { type: 'roll', keep };
}

/** Spielt wie in der Praxis: Sechsen umdrehen, Einsen liegen lassen. */
function sensibleAction(turn: Turn, mayStop: boolean): Action {
  if (canFlip(turn)) return { type: 'flip' };
  const ones = INDICES.filter((i) => turn.dice?.[i] === 1);
  if (canStay(turn) && ones.length >= 2) return { type: mayStop ? 'stop' : 'stay' };
  return { type: 'roll', keep: ones };
}

function chooseAction(game: Game, random: boolean, rng: Rng): Action {
  const { round } = game.half;
  if (round.phase === 'first-roll') return { type: 'roll-all' };
  if (round.phase === 'reveal') return { type: 'reveal' };
  const mayStop = canStop(round, game.config);
  return random
    ? randomAction(currentTurn(round), mayStop, rng)
    : sensibleAction(currentTurn(round), mayStop);
}

function checkChips(game: Game): void {
  const { pot, byPlayer } = game.half.chips;
  const values = [pot, ...Object.values(byPlayer)];
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum !== game.config.chipCount || values.some((v) => v < 0 || !Number.isInteger(v))) {
    throw new Error(`Chips verloren: ${JSON.stringify(game.half.chips)}`);
  }
}

export interface Simulation {
  readonly game: Game;
  readonly longestHalf: number;
}

/**
 * Spielt eine Partie. Spielerzahl, Lückenregel, Sperre und Spielweise hängen
 * am Seed. Prüft die Chip-Summe nach jeder Aktion und bricht bei Hängern ab.
 */
export function simulateGame(seed: number): Simulation {
  const rng = createRng(seed);
  const players = Array.from({ length: 2 + (seed % 9) }, (_, i) => `P${i + 1}`);
  const random = rng() < 0.5;
  let game = createGame(players, rng, {
    gapRule: rng() < 0.5 ? 'middle-only' : 'fill-up',
    starterLock: rng() < 0.5,
  });
  checkChips(game);

  for (let player = playerToAct(game); player !== null; player = playerToAct(game)) {
    game = play(game, player, chooseAction(game, random, rng), rng);
    checkChips(game);
    if (game.half.results.length > MAX_ROUNDS) throw new Error(`Halbzeit hängt (Seed ${seed})`);
  }
  return { game, longestHalf: Math.max(...game.finished.map((h) => h.results.length)) };
}
