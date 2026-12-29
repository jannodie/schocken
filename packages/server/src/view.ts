import { tableDice, type Dice, type Round, type Turn } from '@schocken/engine';
import type { Session } from '@schocken/session';

/**
 * Entfernt verdeckte Würfel aus dem Spielstand, bevor er den Server verlässt.
 * Sie werden zu Einsen: Die Oberfläche zeigt für sie ohnehin nur den Becher,
 * und wer die Daten selbst ausliest, erfährt nichts.
 */
export function publicSession(session: Session): Session {
  const { game } = session;
  // Nur in der laufenden Runde liegt etwas verdeckt. Beendete Runden (recap, finished) sind aufgedeckt.
  return { ...session, game: { ...game, half: { ...game.half, round: publicRound(game.half.round) } } };
}

function publicRound(round: Round): Round {
  const open = new Set(round.revealed.map((r) => r.player));
  return {
    ...round,
    turns: round.turns.map((turn, i) =>
      (open.has(round.order[i]!) ? turn : publicTurn(turn, tableDice(round, i, false)))),
  };
}

function publicTurn(turn: Turn, shown: readonly unknown[]): Turn {
  if (turn.dice === null || !shown.includes(null)) return turn;
  const hide = (dice: Dice) => dice.map((d, i) => (shown[i] === null ? 1 : d)) as unknown as Dice;
  return {
    ...turn,
    dice: hide(turn.dice),
    history: turn.history.map((t, i) => (i === turn.history.length - 1 ? { ...t, dice: hide(t.dice) } : t)),
  };
}
