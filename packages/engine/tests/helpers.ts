import type { Die, Hand, PlayerId, RevealedHand, Rng } from '../src/index.ts';

/** Zufallsquelle mit festgelegten Würfeln; wirft, wenn mehr gewürfelt wird als erwartet. */
export function fixedDice(...dice: Die[]): Rng {
  const queue = [...dice];
  return () => {
    const next = queue.shift();
    if (next === undefined) throw new Error('Unerwarteter Würfelwurf');
    return (next - 0.5) / 6;
  };
}

export const hands = {
  schockAus: { kind: 'schock-aus', value: 1 },
  jule: { kind: 'jule', value: 7 },
  schock: (value: number): Hand => ({ kind: 'schock', value }),
  general: (value: number): Hand => ({ kind: 'general', value }),
  strasse: (value: number): Hand => ({ kind: 'strasse', value }),
  haus: (value: number): Hand => ({ kind: 'hausnummer', value }),
} as const;

export function shown(player: PlayerId, hand: Hand, throws = 1): RevealedHand {
  return { player, hand, throws };
}
