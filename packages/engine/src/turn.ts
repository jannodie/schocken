import { rollDie } from './dice.ts';
import { RuleError, type Dice, type Die, type DieIndex, type Rng } from './types.ts';

type Flags = readonly [boolean, boolean, boolean];
const NONE: Flags = [false, false, false];

/** Ein einzelner Wurf, wie er gefallen ist. */
export interface Throw {
  readonly dice: Dice;
  /** Würfel, die bei diesem Wurf schon beiseitelagen, also nicht im Becher waren. */
  readonly aside: Flags;
}

/** Würfe eines Spielers innerhalb einer Runde. */
export interface Turn {
  /** null, solange noch nicht gewürfelt wurde. */
  readonly dice: Dice | null;
  readonly throws: number;
  /** Alle bisherigen Würfe, der jüngste zuletzt. Umdrehen ändert hier nichts. */
  readonly history: readonly Throw[];
  /** Erlaubte Würfe, ggf. durch den Wurfstop des Startspielers begrenzt. */
  readonly maxThrows: number;
  readonly allowFlip: boolean;
  /** Beiseitegelegte Würfel. Sie kommen in dieser Runde nicht mehr in den Becher. */
  readonly aside: Flags;
  /** Einsen, die durch Umdrehen einer Sechs entstanden sind. */
  readonly flipped: Flags;
  /** Übrige Sechs nach dem Umdrehen: Sie muss neu gewürfelt werden. */
  readonly mustReroll: DieIndex | null;
  /** Alle drei Würfel stammen unverändert aus demselben Wurf. */
  readonly direct: boolean;
  /** Würfelt nicht mehr; das Ergebnis bleibt bis zur Aufdeckrunde stehen. */
  readonly done: boolean;
  /**
   * Der letzte erlaubte Wurf liegt unter dem Becher: Bis zum Aufdecken sieht
   * ihn niemand, auch nicht der Werfer. Beiseitegelegte Würfel bleiben sichtbar.
   */
  readonly covered: boolean;
}

export function createTurn(maxThrows: number, allowFlip: boolean): Turn {
  return {
    dice: null,
    throws: 0,
    history: [],
    maxThrows,
    allowFlip,
    aside: NONE,
    flipped: NONE,
    mustReroll: null,
    direct: false,
    done: false,
    covered: false,
  };
}

export function canRoll(turn: Turn): boolean {
  return !turn.done && turn.throws < turn.maxThrows;
}

/** Fiel diese Sechs im jüngsten Wurf? Beiseitegelegte stammen aus einem früheren und zählen beim Umdrehen nicht. */
const isFreshSix = (turn: Turn, i: DieIndex) => turn.dice?.[i] === 6 && !turn.aside[i];

export function canFlip(turn: Turn): boolean {
  return (
    turn.allowFlip &&
    turn.mustReroll === null &&
    // Die übrige Sechs muss noch neu gewürfelt werden können.
    canRoll(turn) &&
    ([0, 1, 2] as const).filter((i) => isFreshSix(turn, i)).length >= 2
  );
}

/** Darf der Spieler sein Ergebnis stehen lassen? */
export function canStay(turn: Turn): boolean {
  return !turn.done && turn.dice !== null && turn.mustReroll === null;
}

function mapDice<T>(fn: (i: DieIndex) => T): [T, T, T] {
  return [fn(0), fn(1), fn(2)];
}

/**
 * Legt die Würfel in `keep` beiseite und würfelt die übrigen neu. Früher
 * beiseitegelegte Würfel bleiben immer liegen. Nach dem letzten erlaubten Wurf
 * bleibt das Ergebnis automatisch stehen.
 */
export function rollTurn(turn: Turn, keep: readonly DieIndex[], rng: Rng): Turn {
  if (!canRoll(turn)) throw new RuleError('Kein Wurf mehr erlaubt.');
  if (!keep.every((i) => i === 0 || i === 1 || i === 2)) {
    throw new RuleError('Ungültige Auswahl beiseitegelegter Würfel.');
  }
  const { dice } = turn;
  if (dice === null && keep.length > 0) {
    throw new RuleError('Vor dem ersten Wurf gibt es nichts beiseitezulegen.');
  }
  const aside = mapDice((i) => turn.aside[i] || keep.includes(i));
  if (aside.every(Boolean)) throw new RuleError('Mindestens ein Würfel muss gewürfelt werden.');
  if (turn.mustReroll !== null && aside[turn.mustReroll]) {
    throw new RuleError('Die übrige Sechs muss neu gewürfelt werden.');
  }

  const throws = turn.throws + 1;
  const rolled = mapDice<Die>((i) => (dice !== null && aside[i] ? dice[i] : rollDie(rng)));
  return {
    ...turn,
    dice: rolled,
    throws,
    history: [...turn.history, { dice: rolled, aside }],
    aside,
    mustReroll: null,
    direct: !aside.some(Boolean),
    done: throws >= turn.maxThrows,
    covered: throws >= turn.maxThrows,
  };
}

/**
 * Was der Tisch sieht: Alle Würfe liegen offen, nur der verdeckte letzte nicht.
 * null steht für einen Würfel unter dem Becher.
 */
export function visibleDice(turn: Turn, revealed: boolean): readonly (Die | null)[] {
  const { dice } = turn;
  if (dice === null) return [];
  return dice.map((d, i) => (!turn.covered || revealed || turn.aside[i] ? d : null));
}

/**
 * Dreht alle Sechsen des jüngsten Wurfs bis auf eine zu Einsen um. Die Einsen liegen damit
 * beiseite, die letzte Sechs muss neu gewürfelt werden.
 */
export function flipSixes(turn: Turn): Turn {
  const { dice } = turn;
  if (dice === null || !canFlip(turn)) throw new RuleError('Umdrehen ist hier nicht erlaubt.');
  const rest = ([2, 1, 0] as const).find((i) => isFreshSix(turn, i))!;
  const flips = (i: DieIndex) => isFreshSix(turn, i) && i !== rest;
  return {
    ...turn,
    dice: mapDice<Die>((i) => (flips(i) ? 1 : dice[i])),
    aside: mapDice((i) => flips(i) || turn.aside[i]),
    flipped: mapDice((i) => flips(i) || turn.flipped[i]),
    mustReroll: rest,
    direct: false,
  };
}

export function stayTurn(turn: Turn): Turn {
  if (!canStay(turn)) throw new RuleError('Stehenlassen ist hier nicht erlaubt.');
  return { ...turn, done: true };
}

/**
 * Begrenzt die erlaubten Würfe nachträglich (Wurfstop). Ist der liegende Wurf
 * damit der letzte, bleibt er wie jeder letzte Wurf bis zum Aufdecken verdeckt.
 */
export function limitTurn(turn: Turn, maxThrows: number): Turn {
  const ends = !turn.done && turn.throws >= maxThrows;
  return { ...turn, maxThrows, done: turn.done || ends, covered: turn.covered || ends };
}
