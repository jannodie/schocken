import { describe, expect, it } from 'vitest';
import {
  createConfig, PRESETS, RuleError, settleRound, type Chips, type Hand,
} from '../src/index.ts';
import { hands, shown } from './helpers.ts';

const total = (c: Chips) => c.pot + Object.values(c.byPlayer).reduce((a, b) => a + b, 0);

/** A gewinnt mit `hand`, B verliert mit einer Hausnummer. */
function settle(hand: Hand, chips: Chips, config = createConfig()) {
  const out = settleRound([shown('A', hand), shown('B', hands.haus(221))], chips, config);
  expect(out.result).toMatchObject({ winner: 'A', loser: 'B' });
  expect(total(out.chips)).toBe(total(chips));
  return out.chips;
}

describe('Chip-Verschiebung', () => {
  it('Mitte voll: Der Verlierer bekommt den Wert der Gewinnerhand aus der Mitte', () => {
    expect(settle(hands.schock(5), { pot: 13, byPlayer: { A: 0, B: 0 } }))
      .toEqual({ pot: 8, byPlayer: { A: 0, B: 5 } });
  });

  it('Hausnummer gegen Hausnummer kostet einen Chip', () => {
    expect(settle(hands.haus(653), { pot: 13, byPlayer: { A: 0, B: 0 } }).byPlayer).toEqual({ A: 0, B: 1 });
  });

  it('Lückenregel A: 2 in der Mitte, Schock 5: Verlierer bekommt 2, Gewinner behält seine', () => {
    expect(settle(hands.schock(5), { pot: 2, byPlayer: { A: 6, B: 5 } }))
      .toEqual({ pot: 0, byPlayer: { A: 6, B: 7 } });
  });

  it('Lückenregel B: 2 in der Mitte, Schock 5: Verlierer bekommt 5, Gewinner gibt 3 ab', () => {
    expect(settle(hands.schock(5), { pot: 2, byPlayer: { A: 6, B: 5 } }, PRESETS.auffuellen))
      .toEqual({ pot: 0, byPlayer: { A: 3, B: 10 } });
  });

  it('Lückenregel B: Der Gewinner gibt höchstens ab, was er hat', () => {
    expect(settle(hands.schock(5), { pot: 2, byPlayer: { A: 1, B: 10 } }, PRESETS.auffuellen))
      .toEqual({ pot: 0, byPlayer: { A: 0, B: 13 } });
  });

  it('Mitte leer: Gewinner mit 5 Chips und Schock 3 gibt 3 ab', () => {
    expect(settle(hands.schock(3), { pot: 0, byPlayer: { A: 5, B: 8 } }).byPlayer).toEqual({ A: 2, B: 11 });
  });

  it('Mitte leer: Gewinner mit 5 Chips und Jule gibt alle 5 ab', () => {
    expect(settle(hands.jule, { pot: 0, byPlayer: { A: 5, B: 8 } }).byPlayer).toEqual({ A: 0, B: 13 });
  });

  it('Schock aus gibt dem Verlierer alle Chips', () => {
    expect(settle(hands.schockAus, { pot: 4, byPlayer: { A: 3, B: 2, C: 4 } }))
      .toEqual({ pot: 0, byPlayer: { A: 0, B: 13, C: 0 } });
  });
});

describe('Regelwerk', () => {
  it('hat die Standardwerte aus dem Plan', () => {
    expect(createConfig()).toMatchObject({
      chipCount: 13, halfChip: true, maxThrows: 3, starterLock: true, gapRule: 'middle-only',
    });
  });

  it.each([{ chipCount: 0 }, { maxThrows: 1.5 }, { chipCount: NaN }])('weist %j ab', (o) => {
    expect(() => createConfig(o)).toThrow(RuleError);
  });
});
