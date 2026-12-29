import type { Config } from './config.ts';
import {
  currentPlayer,
  playRound,
  settleRound,
  startRound,
  type Action,
  type Chips,
  type Round,
  type RoundResult,
} from './round.ts';
import { RuleError, type PlayerId, type Rng } from './types.ts';

/** Eine Halbzeit; das Finale ist eine Halbzeit mit zwei Spielern. */
export interface Half {
  /** Teilnehmer in Sitzreihenfolge. */
  readonly players: readonly PlayerId[];
  readonly chips: Chips;
  /** Startspieler der laufenden Runde. */
  readonly starter: PlayerId;
  readonly round: Round;
  readonly results: readonly RoundResult[];
  readonly loser: PlayerId | null;
}

/** Wer noch mitspielt: alle, solange die Mitte Chips hat; danach nur wer Chips hat. */
export function activePlayers(players: readonly PlayerId[], chips: Chips): PlayerId[] {
  return players.filter((id) => chips.pot > 0 || (chips.byPlayer[id] ?? 0) > 0);
}

/** Aktive Spieler in Sitzreihenfolge, beginnend beim Startspieler. */
function turnOrder(players: readonly PlayerId[], chips: Chips, starter: PlayerId): PlayerId[] {
  const active = activePlayers(players, chips);
  const start = active.indexOf(starter);
  if (start < 0) throw new RuleError('Der Startspieler spielt nicht mit.');
  return [...active.slice(start), ...active.slice(0, start)];
}

export function startHalf(
  players: readonly PlayerId[],
  starter: PlayerId,
  config: Config,
): Half {
  const chips: Chips = {
    pot: config.chipCount,
    byPlayer: Object.fromEntries(players.map((id) => [id, 0])),
  };
  return {
    players,
    chips,
    starter,
    round: startRound(turnOrder(players, chips, starter), config),
    results: [],
    loser: null,
  };
}

/** Wertet eine vollständig aufgedeckte Runde aus und beendet ggf. die Halbzeit. */
export function finishRound(half: Half, config: Config): Half {
  if (half.loser !== null) throw new RuleError('Die Halbzeit ist bereits beendet.');
  if (currentPlayer(half.round) !== null) throw new RuleError('Die Runde läuft noch.');

  const { chips, result } = settleRound(half.round.revealed, half.chips, config);
  const settled = { ...half, chips, results: [...half.results, result] };
  // Chips wandern nur zum Verlierer, also kann nur er alle Chips haben.
  if (chips.byPlayer[result.loser] === config.chipCount) {
    return { ...settled, loser: result.loser };
  }
  return {
    ...settled,
    starter: result.loser,
    round: startRound(turnOrder(half.players, chips, result.loser), config),
  };
}

export function playHalf(half: Half, action: Action, config: Config, rng: Rng): Half {
  if (half.loser !== null) throw new RuleError('Die Halbzeit ist bereits beendet.');
  const next = { ...half, round: playRound(half.round, action, config, rng) };
  return currentPlayer(next.round) === null ? finishRound(next, config) : next;
}
