// Aufruf: npm run simulate -- [Anzahl]
import { simulateGame } from '../tests/simulate.ts';

const count = Number(process.argv[2] ?? 10_000);
const start = performance.now();
let finals = 0;
let rounds = 0;
let longest = 0;
for (let seed = 1; seed <= count; seed++) {
  const { game, longestHalf } = simulateGame(seed);
  if (game.stage === 'final') finals++;
  rounds += game.finished.reduce((sum, h) => sum + h.results.length, 0);
  longest = Math.max(longest, longestHalf);
}
console.log(`${count} Partien ohne Chip-Verlust oder Hänger`);
console.log(`Finale: ${finals}, Runden je Partie: ${(rounds / count).toFixed(1)}, längste Halbzeit: ${longest} Runden`);
console.log(`Dauer: ${((performance.now() - start) / 1000).toFixed(1)} s`);
