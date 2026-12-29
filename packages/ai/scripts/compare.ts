// Aufruf: npm run compare -- [Partien]
import { LEVELS, type Level } from '../src/index.ts';
import { duel, playGame } from '../tests/tournament.ts';

const games = Number(process.argv[2] ?? 1000);
const percent = (x: number) => `${(x * 100).toFixed(1)} %`;
console.log(`Je ${games} Partien zu zweit, Anteil Siege:`);
for (const [a, b] of [['schwer', 'leicht'], ['schwer', 'mittel'], ['mittel', 'leicht']] as [Level, Level][]) {
  const start = performance.now();
  console.log(`  ${a} gegen ${b}: ${percent(duel(a, b, games))} (${((performance.now() - start) / 1000).toFixed(1)} s)`);
}
const lost = new Map<Level, number>(LEVELS.map((l) => [l, 0]));
for (let seed = 1; seed <= games; seed++) {
  const seats = LEVELS.map((_, i) => LEVELS[(i + seed) % 3]!);
  const loser = seats[playGame(seats, seed)]!;
  lost.set(loser, lost.get(loser)! + 1);
}
console.log(`Alle drei an einem Tisch, wie oft jede Stufe das Spiel verliert:`);
for (const [level, n] of lost) console.log(`  ${level}: ${percent(n / games)}`);
