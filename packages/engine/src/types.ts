export type Die = 1 | 2 | 3 | 4 | 5 | 6;
export type Dice = readonly [Die, Die, Die];
/** Position eines Würfels im Becher. */
export type DieIndex = 0 | 1 | 2;

/** Zufallsquelle: liefert Zahlen in [0, 1). Einzige Zufallsquelle der Engine. */
export type Rng = () => number;

export type PlayerId = string;

export type HandKind =
  | 'schock-aus'
  | 'jule'
  | 'schock'
  | 'general'
  | 'strasse'
  | 'hausnummer';

export interface Hand {
  readonly kind: HandKind;
  /**
   * Rang innerhalb derselben Art: Schock 2-6, General 2-6, höchste Zahl der
   * Straße, Hausnummer als dreistellige Zahl (6-5-3 = 653).
   */
  readonly value: number;
}

/** Aufgedecktes Ergebnis eines Spielers. */
export interface RevealedHand {
  readonly player: PlayerId;
  readonly hand: Hand;
  readonly throws: number;
}

/** Fehler bei einem regelwidrigen Zug oder einer ungültigen Konfiguration. */
export class RuleError extends Error {
  override name = 'RuleError';
}
