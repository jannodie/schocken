import { describe, expect, it } from 'vitest';
import {
  canFlip, createConfig, createTurn, flipSixes, limitTurn, playRound, rollTurn, RuleError, startRound, stayTurn,
} from '../src/index.ts';
import type { Die, Turn } from '../src/index.ts';
import { fixedDice } from './helpers.ts';

const FACES: readonly Die[] = [1, 2, 3, 4, 5, 6];
const ALL_THROWS = FACES.flatMap((a) => FACES.flatMap((b) => FACES.map((c) => [a, b, c] as const)));
const sixes = (turn: Turn) => turn.dice!.filter((d) => d === 6).length;

describe('Sechsen umdrehen, alle 216 Würfe', () => {
  it('geht genau bei zwei oder drei Sechsen, solange noch ein Wurf übrig ist', () => {
    for (const dice of ALL_THROWS) {
      for (const before of [0, 1]) {
        let turn = createTurn(3, true);
        for (let n = 0; n < before; n++) turn = rollTurn(turn, [], fixedDice(2, 3, 4));
        turn = rollTurn(turn, [], fixedDice(...dice));
        expect(canFlip(turn), `${dice} nach Wurf ${turn.throws}`).toBe(sixes(turn) >= 2);
      }
      const last = rollTurn(createTurn(1, true), [], fixedDice(...dice));
      expect(canFlip(last), `${dice} als letzter Wurf`).toBe(false);
    }
  });

  it('zählt im 2. Wurf nur die Sechsen, die gerade gefallen sind', () => {
    for (const dice of ALL_THROWS) for (const keep of [[0], [1], [2], [0, 1], [0, 2], [1, 2]] as const) {
      const first = rollTurn(createTurn(3, true), [], fixedDice(...dice));
      for (const a of FACES) for (const b of keep.length === 1 ? FACES : [1 as const]) {
        const rolled = keep.length === 1 ? [a, b] : [a];
        const turn = rollTurn(first, keep, fixedDice(...rolled));
        expect(canFlip(turn), `${dice}, beiseite ${keep}, dann ${rolled}`).toBe(rolled.filter((d) => d === 6).length >= 2);
      }
    }
  });

  it('macht aus zwei Sechsen eine Eins und aus dreien zwei; die übrige muss neu', () => {
    for (const dice of ALL_THROWS.filter((d) => d.filter((x) => x === 6).length >= 2)) {
      const before = rollTurn(createTurn(3, true), [], fixedDice(...dice));
      const after = flipSixes(before);
      const count = sixes(before);
      expect(after.dice!.filter((d) => d === 1).length - before.dice!.filter((d) => d === 1).length).toBe(count - 1);
      expect(sixes(after)).toBe(1);
      const rest = after.mustReroll!;
      expect(after.dice![rest]).toBe(6);
      expect(() => stayTurn(after)).toThrow(RuleError);
      expect(() => rollTurn(after, [rest], fixedDice(1, 1))).toThrow(RuleError);
      expect(() => flipSixes(after)).toThrow(RuleError);
    }
  });

  it('geht nach Stehenlassen und Wurfstop nicht mehr', () => {
    const turn = rollTurn(createTurn(3, true), [], fixedDice(6, 6, 2));
    expect(canFlip(stayTurn(turn))).toBe(false);
    expect(canFlip(limitTurn(turn, 1))).toBe(false);
  });

  it('geht beim Aufdecken nicht mehr', () => {
    const config = createConfig();
    const rng = fixedDice(6, 6, 2, 3, 4, 5);
    // Der Startspieler lässt stehen (Wurfstop bei 1), damit ist die Runde beim Aufdecken oder vorbei.
    let round = startRound(['A', 'B'], config);
    for (const type of ['roll-all', 'stay'] as const) round = playRound(round, { type }, config, rng);
    expect(round.phase).not.toBe('throws');
    expect(() => playRound(round, { type: 'flip' }, config, rng)).toThrow(RuleError);
  });
});
