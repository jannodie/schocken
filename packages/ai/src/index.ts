import type { Action, Game, Rng } from '@schocken/engine';
import { expertAction } from './expert.ts';
import { beginnerAction, habitAction } from './habits.ts';
import { tableView } from './view.ts';

export type Level = 'leicht' | 'mittel' | 'schwer';
export const LEVELS: readonly Level[] = ['leicht', 'mittel', 'schwer'];

/** Zug des Computergegners, der gerade dran ist. Ausgeführt und geprüft wird er von der Engine. */
export function chooseAction(game: Game, level: Level, rng: Rng): Action {
  const { phase } = game.half.round;
  if (phase === 'first-roll') return { type: 'roll-all' };
  if (phase === 'reveal') return { type: 'reveal' };
  const view = tableView(game);
  switch (level) {
    case 'leicht': return beginnerAction(view, rng);
    case 'mittel': return habitAction(view);
    case 'schwer': return expertAction(view);
  }
}
