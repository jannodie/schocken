import { createConfig, type Config } from './config.ts';
import { rollDice } from './dice.ts';
import { playHalf, startHalf, type Half } from './half.ts';
import { houseNumber } from './hands.ts';
import { currentPlayer, type Action } from './round.ts';
import { RuleError, type Dice, type PlayerId, type Rng } from './types.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;

export type Stage = 'half-1' | 'half-2' | 'final';

export interface OpeningRoll {
  readonly player: PlayerId;
  readonly dice: Dice;
}

/** Ein ganzes Spiel: zwei Halbzeiten und ggf. ein Finale. */
export interface Game {
  readonly config: Config;
  readonly players: readonly PlayerId[];
  /** Würfe um den Beginn; jeder weitere Eintrag ist ein Stechen bei Gleichstand. */
  readonly opening: readonly (readonly OpeningRoll[])[];
  readonly stage: Stage;
  /** Laufender Abschnitt; nach Spielende der letzte. */
  readonly half: Half;
  /** Beendete Abschnitte in Reihenfolge. */
  readonly finished: readonly Half[];
  readonly halfChipHolder: PlayerId | null;
  readonly loser: PlayerId | null;
}

/**
 * Stechen um den Beginn: Die höchste Hausnummer beginnt. Haben mehrere dieselbe
 * höchste, würfeln nur diese erneut, bis einer allein vorne liegt.
 */
export function rollOpening(
  players: readonly PlayerId[],
  rng: Rng,
): { starter: PlayerId; opening: OpeningRoll[][] } {
  const opening: OpeningRoll[][] = [];
  let contenders = players;
  for (;;) {
    const rolls = contenders.map((player) => ({ player, dice: rollDice(rng) }));
    opening.push(rolls);
    const best = Math.max(...rolls.map((r) => houseNumber(r.dice)));
    contenders = rolls.filter((r) => houseNumber(r.dice) === best).map((r) => r.player);
    const [starter, tied] = contenders;
    if (starter === undefined) throw new RuleError('Das Stechen braucht Spieler.');
    if (tied === undefined) return { starter, opening };
  }
}

/** Startet ein Spiel. `players` steht in Sitzreihenfolge. */
export function createGame(
  players: readonly PlayerId[],
  rng: Rng,
  overrides: Partial<Config> = {},
): Game {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RuleError(`Erlaubt sind ${MIN_PLAYERS} bis ${MAX_PLAYERS} Spieler.`);
  }
  if (new Set(players).size !== players.length) {
    throw new RuleError('Jeder Spieler darf nur einmal mitspielen.');
  }
  const config = createConfig(overrides);
  const { starter, opening } = rollOpening(players, rng);
  return {
    config,
    players: [...players],
    opening,
    stage: 'half-1',
    half: startHalf([...players], starter, config),
    finished: [],
    halfChipHolder: null,
    loser: null,
  };
}

/** Spieler am Zug oder null nach Spielende. */
export function playerToAct(game: Game): PlayerId | null {
  return game.loser === null ? currentPlayer(game.half.round) : null;
}

/** Was nach einer verlorenen Halbzeit kommt; null heißt: Das Spiel ist aus. */
export function nextStage(
  stage: Stage,
  players: readonly PlayerId[],
  firstLoser: PlayerId,
  loser: PlayerId,
): { stage: Stage; players: readonly PlayerId[] } | null {
  if (stage === 'half-1') return { stage: 'half-2', players };
  if (stage === 'half-2' && firstLoser !== loser) {
    return { stage: 'final', players: players.filter((id) => id === firstLoser || id === loser) };
  }
  return null;
}

/** Führt nach dem Ende eines Abschnitts in den nächsten über. */
export function advanceStage(game: Game): Game {
  const loser = game.half.loser;
  if (loser === null) throw new RuleError('Die Halbzeit läuft noch.');
  if (game.loser !== null) throw new RuleError('Das Spiel ist bereits beendet.');
  const finished = [...game.finished, game.half];

  const firstLoser = finished[0]!.loser!;
  const next = nextStage(game.stage, game.players, firstLoser, loser);
  if (next === null) return { ...game, finished, loser };
  return {
    ...game,
    finished,
    stage: next.stage,
    half: startHalf(next.players, loser, game.config),
    halfChipHolder: game.config.halfChip ? firstLoser : null,
  };
}

/**
 * Führt die Aktion des Spielers am Zug aus und liefert den neuen Zustand.
 * Der alte Zustand bleibt unverändert; Regelverstöße werfen einen RuleError.
 */
export function play(game: Game, player: PlayerId, action: Action, rng: Rng): Game {
  if (game.loser !== null) throw new RuleError('Das Spiel ist bereits beendet.');
  if (player !== playerToAct(game)) throw new RuleError('Dieser Spieler ist nicht am Zug.');
  const next = { ...game, half: playHalf(game.half, action, game.config, rng) };
  return next.half.loser === null ? next : advanceStage(next);
}
