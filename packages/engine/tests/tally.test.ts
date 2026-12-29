import { describe, expect, it } from 'vitest';
import {
  addRound, chipValue, correctRound, createGame, createRng, play, playerToAct, PRESETS, startTally, tallyState,
  type HandKind, type RoundResult, type Tally, type TallyRound,
} from '../src/index.ts';

const round = (winner: string, loser: string, hand: HandKind, schock: number | null = null): TallyRound =>
  ({ winner, loser, hand, schock, throws: null });
const tally = (rounds: TallyRound[], players = ['A', 'B', 'C'], config = {}) =>
  rounds.reduce(addRound, startTally(players, 'A', config));

describe('Kneipen-Protokoll', () => {
  it('verbucht eine Runde und lässt den Verlierer beginnen', () => {
    const state = tallyState(tally([round('A', 'B', 'schock', 5)]));
    expect(state.chips).toEqual({ pot: 8, byPlayer: { A: 0, B: 5, C: 0 } });
    expect(state).toMatchObject({ stage: 'half-1', starter: 'B', loser: null });
  });

  it('kommt für jede Partie der Engine zum selben Stand', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = createRng(seed);
      const players = ['A', 'B', 'C', 'D', 'E'].slice(0, 2 + (seed % 4));
      let game = createGame(players, rng, PRESETS[seed % 2 ? 'standard' : 'auffuellen']);
      let noted: Tally = startTally(players, game.half.starter, game.config);
      while (game.loser === null) {
        const before = game;
        const { phase } = game.half.round;
        game = play(game, playerToAct(game)!, { type: phase === 'first-roll' ? 'roll-all' : phase === 'reveal' ? 'reveal' : 'stay' }, rng);
        const ended = game.finished.length > before.finished.length;
        const half = ended ? game.finished.at(-1)! : game.half;
        if (half.results.length === before.half.results.length) continue;

        const { winner, loser, ranking, fromPot, fromWinner, schockAus }: RoundResult = half.results.at(-1)!;
        const { hand, throws } = ranking[0]!;
        noted = addRound(noted, { winner, loser, hand: hand.kind, schock: hand.kind === 'schock' ? hand.value : null, throws });
        const state = tallyState(noted);
        expect(state.log.at(-1)!.result).toEqual({ winner, loser, fromPot, fromWinner, schockAus });
        expect(state.log.at(-1)!.stageLoser).toBe(ended ? half.loser : null);
        expect(state.loser).toBe(game.loser);
        expect(state.halfChipHolder).toBe(game.halfChipHolder);
        expect(state.chips).toEqual(game.half.chips);
        if (game.loser !== null) continue;
        expect(state.stage).toBe(game.stage);
        expect(state.starter).toBe(game.half.starter);
        expect(new Set(state.active)).toEqual(new Set(game.half.round.order));
      }
    }
  });

  it('lehnt ab, was am Tisch nicht passiert sein kann', () => {
    const base = tally([round('A', 'B', 'schock', 6), round('A', 'B', 'schock', 6), round('A', 'C', 'hausnummer')]);
    expect(tallyState(base).active).toEqual(['B', 'C']);
    for (const bad of [
      round('A', 'B', 'jule'), round('B', 'B', 'jule'), round('B', 'X', 'jule'), round('B', 'C', 'schock'),
      round('B', 'C', 'schock', 7), round('B', 'C', 'jule', 3), round('B', 'C', 'quatsch' as HandKind),
      { ...round('B', 'C', 'jule'), throws: 4 },
    ]) expect(() => addRound(base, bad), JSON.stringify(bad)).toThrow();
    const over = tally([round('A', 'B', 'schock-aus'), round('A', 'B', 'schock-aus')]);
    expect(tallyState(over).loser).toBe('B');
    expect(() => addRound(over, round('A', 'B', 'jule'))).toThrow('beendet');
    expect(() => startTally(['A'], 'A')).toThrow();
    expect(() => startTally(['A', 'B'], 'C')).toThrow();
  });

  it('rechnet nach einer Korrektur alle späteren Runden neu', () => {
    const wrong = tally([round('A', 'B', 'schock', 5), round('C', 'A', 'strasse')]);
    const { tally: fixed, dropped } = correctRound(wrong, 0, round('A', 'C', 'general'));
    expect(dropped).toBe(0);
    expect(tallyState(fixed).chips).toEqual({ pot: 8, byPlayer: { A: 2, B: 0, C: 3 } });
    expect(tallyState(correctRound(wrong, 0, null).tally).chips).toEqual({ pot: 11, byPlayer: { A: 2, B: 0, C: 0 } });
  });

  it('sagt, wie viele spätere Runden nach einer Korrektur nicht mehr passen', () => {
    const base = tally([round('A', 'B', 'schock-aus'), round('A', 'C', 'schock-aus'), round('B', 'C', 'jule'), round('B', 'C', 'jule')]);
    expect(tallyState(base).stage).toBe('final');
    // Verliert B auch die 2. Halbzeit, gibt es kein Finale.
    const { tally: fixed, dropped } = correctRound(base, 1, round('A', 'B', 'schock-aus'));
    expect(dropped).toBe(2);
    expect(tallyState(fixed).loser).toBe('B');
    expect(() => correctRound(base, 9, null)).toThrow();
    expect(() => correctRound(base, 0, round('A', 'A', 'jule'))).toThrow();
  });

  it('nutzt die Chipwerte des Regelwerks', () => {
    const { config } = startTally(['A', 'B'], 'A');
    expect(tallyState(tally([round('A', 'B', 'jule')])).chips.byPlayer['B']).toBe(chipValue({ kind: 'jule', value: 7 }, config));
  });
});
