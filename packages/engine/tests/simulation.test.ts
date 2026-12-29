import { expect, it } from 'vitest';
import { simulateGame } from './simulate.ts';

// Abnahmekriterium Phase 1. simulateGame prüft jede Aktion auf Chip-Verlust und Hänger.
it('10.000 Partien laufen ohne Chip-Verlust und ohne Hänger durch', { timeout: 120_000 }, () => {
  let finals = 0;
  for (let seed = 1; seed <= 10_000; seed++) {
    const { game } = simulateGame(seed);
    const losers = game.finished.map((h) => h.loser);
    // Finale genau dann, wenn die Halbzeiten verschiedene Verlierer hatten.
    if (losers.length !== (losers[0] === losers[1] ? 2 : 3) || game.loser !== losers.at(-1)) {
      throw new Error(`Falscher Spielverlauf (Seed ${seed})`);
    }
    if (game.stage === 'final') finals++;
  }
  // Beide Wege zum Spielende kommen vor.
  expect(finals).toBeGreaterThan(0);
  expect(finals).toBeLessThan(10_000);
});
