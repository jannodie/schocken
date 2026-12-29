import type { Config } from './config.ts';
import type { Dice, Hand, HandKind, RevealedHand } from './types.ts';

const RANK: Record<HandKind, number> = {
  'schock-aus': 5,
  jule: 4,
  schock: 3,
  general: 2,
  strasse: 1,
  hausnummer: 0,
};

/** Hausnummer als Zahl, höchster Würfel zuerst: 3-6-5 ergibt 653. */
export function houseNumber(dice: Dice): number {
  const [a, b, c] = [...dice].sort((x, y) => y - x) as [number, number, number];
  return a * 100 + b * 10 + c;
}

/**
 * Erkennt die Hand.
 * @param direct true, wenn alle drei Würfel im selben Wurf gefallen sind.
 *   Nur dann zählen Jule, General und Straße.
 */
export function recognizeHand(dice: Dice, direct: boolean): Hand {
  const [low, mid, high] = [...dice].sort((x, y) => x - y) as [number, number, number];

  if (low === 1 && mid === 1) {
    return high === 1
      ? { kind: 'schock-aus', value: 1 }
      : { kind: 'schock', value: high };
  }
  if (direct) {
    if (low === 1 && mid === 2 && high === 4) return { kind: 'jule', value: 7 };
    if (low === high) return { kind: 'general', value: high };
    if (mid === low + 1 && high === mid + 1) return { kind: 'strasse', value: high };
  }
  return { kind: 'hausnummer', value: houseNumber(dice) };
}

/** Positiv, wenn a die höhere Hand ist; 0 bei gleicher Hand. */
export function compareHands(a: Hand, b: Hand): number {
  return RANK[a.kind] - RANK[b.kind] || a.value - b.value;
}

/** Chipwert einer Hand. Schock aus verschiebt alle Chips. */
export function chipValue(hand: Hand, config: Config): number {
  switch (hand.kind) {
    case 'schock-aus':
      return config.chipCount;
    case 'schock':
      return hand.value;
    default:
      return config.handChips[hand.kind];
  }
}

/**
 * Sortiert aufgedeckte Hände von der besten zur schlechtesten.
 * Die Eingabe muss in Aufdeck-Reihenfolge stehen: Bei gleicher Hand gewinnen
 * weniger Würfe, danach wer zuerst aufgedeckt hat (stabile Sortierung).
 */
export function rankHands(revealed: readonly RevealedHand[]): RevealedHand[] {
  return [...revealed].sort((a, b) => compareHands(b.hand, a.hand) || a.throws - b.throws);
}
