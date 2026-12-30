import type { Config } from './config.ts';
import { chipValue, rankHands, recognizeHand } from './hands.ts';
import {
  canStay,
  createTurn,
  flipSixes,
  limitTurn,
  rollTurn,
  stayTurn,
  visibleDice,
  type Turn,
} from './turn.ts';
import { RuleError, type Die, type DieIndex, type Hand, type PlayerId, type RevealedHand, type Rng } from './types.ts';

export type Action =
  /** Gemeinsamer 1. Wurf aller Spieler, ausgelöst vom Startspieler. */
  | { readonly type: 'roll-all' }
  /** Weiterer Wurf; `keep` legt zusätzliche Würfel endgültig beiseite. */
  | { readonly type: 'roll'; readonly keep?: readonly DieIndex[] }
  | { readonly type: 'flip' }
  /** Ergebnis stehen lassen. Beim Startspieler ist das zugleich der Wurfstop für alle. */
  | { readonly type: 'stay' }
  | { readonly type: 'reveal' };

/**
 * Ablauf einer Runde:
 * - first-roll: Alle würfeln gemeinsam den 1. Wurf.
 * - throws: Reihum macht jeder seine restlichen Würfe.
 * - reveal: Reihum wird aufgedeckt. Erst danach steht das Ergebnis fest.
 *   Was offen auf dem Tisch liegt, zählt von selbst; angetippt wird nur, was unter dem Becher liegt.
 */
export type RoundPhase = 'first-roll' | 'throws' | 'reveal' | 'done';

/** Laufende Runde. */
export interface Round {
  readonly phase: RoundPhase;
  /** Reihenfolge am Tisch, der Startspieler zuerst. */
  readonly order: readonly PlayerId[];
  /** Position des Spielers am Zug in `order`. */
  readonly current: number;
  /** Würfe aller Spieler, gleiche Reihenfolge wie `order`. */
  readonly turns: readonly Turn[];
  readonly revealed: readonly RevealedHand[];
}

export interface Chips {
  readonly pot: number;
  readonly byPlayer: Readonly<Record<PlayerId, number>>;
}

/** Wohin die Chips einer Runde wandern. */
export interface ChipMove {
  readonly fromPot: number;
  readonly fromWinner: number;
  /** Mit Schock aus gewonnen: Der Verlierer verliert sofort die Halbzeit. */
  readonly schockAus: boolean;
}

export interface RoundResult extends ChipMove {
  /** Von der besten zur schlechtesten Hand. */
  readonly ranking: readonly RevealedHand[];
  readonly winner: PlayerId;
  readonly loser: PlayerId;
}

export function startRound(order: readonly PlayerId[], config: Config): Round {
  if (order.length < 2) throw new RuleError('Eine Runde braucht mindestens zwei Spieler.');
  return {
    phase: 'first-roll',
    order,
    current: 0,
    turns: order.map(() => createTurn(config.maxThrows, config.allowFlipSixes)),
    revealed: [],
  };
}

/** Spieler am Zug oder null, wenn alle aufgedeckt haben. */
export function currentPlayer(round: Round): PlayerId | null {
  return round.phase === 'done' ? null : (round.order[round.current] ?? null);
}

/** Würfe des Spielers am Zug. */
export function currentTurn(round: Round): Turn {
  const turn = round.turns[round.current];
  if (!turn) throw new RuleError('Die Runde ist bereits beendet.');
  return turn;
}

/** Begrenzt „Stehen lassen“ jetzt alle anderen (Wurfstop)? */
export function canStop(round: Round, config: Config): boolean {
  return (
    config.starterLock &&
    round.phase === 'throws' &&
    round.current === 0 &&
    canStay(currentTurn(round))
  );
}

/**
 * Was der Tisch von den Würfeln sieht, null steht für einen verdeckten. Wer noch
 * nicht dran war, hat seinen 1. Wurf unter dem Becher: Sonst wüsste der
 * Startspieler vor seinem Wurfstop, was die anderen haben.
 */
export function tableDice(round: Round, index: number, revealed: boolean): readonly (Die | null)[] {
  const turn = round.turns[index];
  if (!turn) return [];
  const waiting = round.phase === 'throws' && index > round.current;
  return waiting && !revealed ? visibleDice(turn, false).map(() => null) : visibleDice(turn, revealed);
}

/** Geht zum nächsten Spieler mit offenen Würfen, sonst in die Aufdeckrunde. */
function withTurns(round: Round, turns: readonly Turn[]): Round {
  const next = turns.findIndex((turn) => !turn.done);
  return next < 0
    ? revealOpen({ ...round, turns, phase: 'reveal', current: 0 })
    : { ...round, turns, phase: 'throws', current: next };
}

function reveal(round: Round): Round {
  const player = currentPlayer(round);
  const { dice, direct, throws } = currentTurn(round);
  if (player === null || dice === null) throw new RuleError('Aufdecken ist hier nicht erlaubt.');
  const revealed = [...round.revealed, { player, hand: recognizeHand(dice, direct), throws }];
  return revealed.length === round.order.length
    ? { ...round, revealed, phase: 'done' }
    : { ...round, revealed, current: round.current + 1 };
}

/**
 * Deckt offene Hände auf, bis ein Becher mit verdeckten Würfeln dran ist. Die
 * Reihenfolge bleibt die am Tisch, sie entscheidet bei völligem Gleichstand.
 */
function revealOpen(round: Round): Round {
  let next = round;
  while (next.phase === 'reveal' && !visibleDice(currentTurn(next), false).includes(null)) next = reveal(next);
  return next;
}

const PHASE_OF: Record<Action['type'], RoundPhase> = {
  'roll-all': 'first-roll',
  roll: 'throws',
  flip: 'throws',
  stay: 'throws',
  reveal: 'reveal',
};

export function playRound(round: Round, action: Action, config: Config, rng: Rng): Round {
  if (PHASE_OF[action.type] !== round.phase) {
    throw new RuleError('Diese Aktion ist in der aktuellen Phase der Runde nicht erlaubt.');
  }
  const replaceCurrent = (turn: Turn) =>
    withTurns(round, round.turns.map((t, i) => (i === round.current ? turn : t)));

  switch (action.type) {
    case 'roll-all':
      return withTurns(round, round.turns.map((turn) => rollTurn(turn, [], rng)));
    case 'roll':
      return replaceCurrent(rollTurn(currentTurn(round), action.keep ?? [], rng));
    case 'flip':
      return replaceCurrent(flipSixes(currentTurn(round)));
    case 'stay': {
      const stayed = stayTurn(currentTurn(round));
      if (!canStop(round, config)) return replaceCurrent(stayed);
      return withTurns(round, round.turns.map((t, i) => (i === round.current ? stayed : limitTurn(t, stayed.throws))));
    }
    case 'reveal':
      return revealOpen(reveal(round));
  }
}

/** Verschiebt Chips zum Verlierer. Maßgeblich ist der Wert der Gewinnerhand. */
export function moveChips(
  winner: PlayerId,
  loser: PlayerId,
  hand: Hand,
  chips: Chips,
  config: Config,
): { chips: Chips; move: ChipMove } {
  const winnerChips = chips.byPlayer[winner] ?? 0;

  if (hand.kind === 'schock-aus') {
    // Halbzeit verloren: Der Verlierer nimmt alle Chips, auch die der anderen.
    const byPlayer = Object.fromEntries(
      Object.keys(chips.byPlayer).map((id) => [id, id === loser ? config.chipCount : 0]),
    );
    return { chips: { pot: 0, byPlayer }, move: { fromPot: chips.pot, fromWinner: winnerChips, schockAus: true } };
  }

  const value = chipValue(hand, config);
  const fromPot = Math.min(value, chips.pot);
  const winnerPays = chips.pot === 0 || config.gapRule === 'fill-up';
  const fromWinner = winnerPays ? Math.min(value - fromPot, winnerChips) : 0;
  return {
    chips: {
      pot: chips.pot - fromPot,
      byPlayer: {
        ...chips.byPlayer,
        [winner]: winnerChips - fromWinner,
        [loser]: (chips.byPlayer[loser] ?? 0) + fromPot + fromWinner,
      },
    },
    move: { fromPot, fromWinner, schockAus: false },
  };
}

/** Wertet aufgedeckte Hände aus (in Aufdeck-Reihenfolge) und verschiebt die Chips. */
export function settleRound(
  revealed: readonly RevealedHand[],
  chips: Chips,
  config: Config,
): { chips: Chips; result: RoundResult } {
  const ranking = rankHands(revealed);
  const best = ranking[0];
  const worst = ranking[ranking.length - 1];
  if (!best || !worst || best.player === worst.player) {
    throw new RuleError('Eine Runde braucht mindestens zwei Spieler.');
  }
  const winner = best.player;
  const loser = worst.player;
  const { chips: after, move } = moveChips(winner, loser, best.hand, chips, config);
  return { chips: after, result: { ranking, winner, loser, ...move } };
}
