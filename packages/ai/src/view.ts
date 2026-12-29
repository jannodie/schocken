import {
  canFlip, canStay, canStop, currentTurn, tableDice,
  type Config, type Die, type DieIndex, type Game, type Turn,
} from '@schocken/engine';

/** Ein Mitspieler, wie ihn der Tisch sieht. */
export interface Rival {
  /** null: Der Würfel liegt unter dem Becher. */
  readonly dice: readonly (Die | null)[];
  readonly aside: readonly boolean[];
  readonly throws: number;
  readonly maxThrows: number;
  readonly mustReroll: DieIndex | null;
  readonly done: boolean;
  /** Sitzt in dieser Runde vor dem Spieler am Zug und gewinnt deshalb bei völligem Gleichstand. */
  readonly before: boolean;
  readonly chips: number;
}

/**
 * Alles, was der Spieler am Zug wissen darf. Verdeckte Würfel fehlen hier,
 * deshalb kann der Computergegner nicht unter fremde Becher schauen.
 */
export interface TableView {
  readonly config: Config;
  readonly pot: number;
  readonly chips: number;
  readonly turn: Turn;
  readonly canFlip: boolean;
  readonly canStay: boolean;
  /** Stehenlassen ist gerade zugleich der Wurfstop für alle anderen. */
  readonly canStop: boolean;
  readonly rivals: readonly Rival[];
}

export function tableView(game: Game): TableView {
  const { round, chips } = game.half;
  const turn = currentTurn(round);
  const chipsOf = (i: number) => chips.byPlayer[round.order[i]!] ?? 0;
  return {
    config: game.config,
    pot: chips.pot,
    chips: chipsOf(round.current),
    turn,
    canFlip: canFlip(turn),
    canStay: canStay(turn),
    canStop: canStop(round, game.config),
    rivals: round.turns.flatMap((t, i) => (i === round.current ? [] : [{
      dice: tableDice(round, i, false),
      aside: t.aside,
      throws: t.throws,
      maxThrows: t.maxThrows,
      mustReroll: t.mustReroll,
      done: t.done,
      before: i < round.current,
      chips: chipsOf(i),
    }])),
  };
}
