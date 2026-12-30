import { describe, expect, it } from 'vitest';
import {
  canFlip, canRoll, canStay, createTurn, flipSixes, recognizeHand, rollTurn, RuleError, stayTurn,
  type Die, type Turn,
} from '../src/index.ts';
import { fixedDice, hands } from './helpers.ts';

const handOf = (turn: Turn) => recognizeHand(turn.dice!, turn.direct);
const first = (...dice: [Die, Die, Die]) => rollTurn(createTurn(3, true), [], fixedDice(...dice));

describe('Würfeln und Beiseitelegen', () => {
  it('würfelt nur die nicht beiseitegelegten Würfel neu', () => {
    const turn = rollTurn(first(1, 5, 3), [0], fixedDice(6, 2));
    expect(turn).toMatchObject({ dice: [1, 6, 2], throws: 2, aside: [true, false, false] });
  });

  it('beiseitegelegte Würfel kommen nicht wieder in den Becher', () => {
    const second = rollTurn(first(1, 5, 3), [0], fixedDice(6, 2));
    // Ohne erneute Auswahl bleibt die Eins trotzdem liegen; gewürfelt werden nur zwei Würfel.
    expect(rollTurn(second, [], fixedDice(4, 4)).dice).toEqual([1, 4, 4]);
    expect(rollTurn(second, [1], fixedDice(5))).toMatchObject({ dice: [1, 6, 5], aside: [true, true, false] });
    expect(() => rollTurn(second, [1, 2], fixedDice())).toThrow(RuleError);
  });

  it('nach dem dritten Wurf bleibt das Ergebnis automatisch stehen', () => {
    const rng = fixedDice(2, 2, 3, 2, 2, 3);
    const second = rollTurn(first(2, 2, 3), [], rng);
    expect(second.done).toBe(false);
    expect(rollTurn(second, [], rng).done).toBe(true);
  });

  it('1 beiseite, dann 2 und 3: Hausnummer statt Straße', () => {
    const turn = rollTurn(first(1, 5, 5), [0], fixedDice(2, 3));
    expect(handOf(turn)).toEqual(hands.haus(321));
  });

  it('1 beiseite, dann 2 und 4: Hausnummer statt Jule', () => {
    const turn = rollTurn(first(1, 5, 5), [0], fixedDice(2, 4));
    expect(handOf(turn)).toEqual(hands.haus(421));
  });

  it('alle drei neu gewürfelt: Straße und Jule zählen auch im 2. Wurf', () => {
    expect(handOf(rollTurn(first(1, 5, 5), [], fixedDice(1, 2, 3)))).toEqual(hands.strasse(3));
    expect(handOf(rollTurn(first(1, 5, 5), [], fixedDice(1, 2, 4)))).toEqual(hands.jule);
  });

  it('erlaubt höchstens drei Würfe und kein Würfeln nach dem Stehenlassen', () => {
    const rng = fixedDice(2, 2, 3, 2, 2, 3);
    const third = rollTurn(rollTurn(first(2, 2, 3), [], rng), [], rng);
    expect(canRoll(third)).toBe(false);
    expect(() => rollTurn(third, [], rng)).toThrow(RuleError);
    expect(() => rollTurn(stayTurn(first(2, 2, 3)), [], rng)).toThrow(RuleError);
  });

  it('weist ungültige Auswahlen und Stehenlassen vor dem Wurf ab', () => {
    const rng = fixedDice();
    expect(() => rollTurn(createTurn(3, true), [0], rng)).toThrow(RuleError);
    expect(() => rollTurn(first(1, 1, 2), [3 as never], rng)).toThrow(RuleError);
    expect(() => rollTurn(first(1, 1, 2), [0, 1, 2], rng)).toThrow(RuleError);
    expect(() => stayTurn(createTurn(3, true))).toThrow(RuleError);
  });
});

describe('Umdrehen', () => {
  it('zwei Sechsen: eine wird Eins, die andere wird neu gewürfelt', () => {
    const flipped = flipSixes(first(6, 3, 6));
    expect(flipped).toMatchObject({ dice: [1, 3, 6], mustReroll: 2, flipped: [true, false, false] });
    expect(rollTurn(flipped, [0, 1], fixedDice(4)).dice).toEqual([1, 3, 4]);
  });

  it('drei Sechsen: zwei werden Einsen, die dritte wird neu gewürfelt', () => {
    const flipped = flipSixes(first(6, 6, 6));
    expect(flipped).toMatchObject({ dice: [1, 1, 6], mustReroll: 2 });
    const turn = rollTurn(flipped, [0, 1], fixedDice(5));
    expect(handOf(turn)).toEqual(hands.schock(5));
  });

  it('die übrige Sechs darf weder liegen bleiben noch stehen bleiben', () => {
    const flipped = flipSixes(first(6, 6, 6));
    expect(canStay(flipped)).toBe(false);
    expect(() => stayTurn(flipped)).toThrow(RuleError);
    expect(() => rollTurn(flipped, [2], fixedDice())).toThrow(RuleError);
    expect(() => flipSixes(flipped)).toThrow(RuleError);
  });

  it('umgedrehte Einsen liegen beiseite', () => {
    const flipped = flipSixes(first(6, 3, 6));
    expect(flipped.aside).toEqual([true, false, false]);
    expect(rollTurn(flipped, [], fixedDice(2, 5)).dice).toEqual([1, 2, 5]);
  });

  it('eine beiseitegelegte Sechs zählt nicht mit', () => {
    const second = rollTurn(first(3, 4, 6), [2], fixedDice(6, 2));
    expect(canFlip(second)).toBe(false);
    expect(() => flipSixes(second)).toThrow(RuleError);
  });

  it('zwei Sechsen aus demselben Wurf gehen auch neben einer beiseitegelegten, die bleibt eine Sechs', () => {
    const second = rollTurn(first(3, 4, 6), [2], fixedDice(6, 6));
    expect(flipSixes(second)).toMatchObject({ dice: [1, 6, 6], mustReroll: 1, aside: [true, false, true], flipped: [true, false, false] });
  });

  it('zwei beiseitegelegte Sechsen lassen sich nicht mehr umdrehen, auch nicht mit einer frischen', () => {
    for (const third of [3, 6] as const) expect(canFlip(rollTurn(first(6, 6, 2), [0, 1], fixedDice(third)))).toBe(false);
  });

  it('ist im dritten Wurf verhindert', () => {
    const rng = fixedDice(6, 6, 2, 6, 6, 2);
    const second = rollTurn(first(2, 3, 5), [], rng);
    expect(canFlip(second)).toBe(true);
    const third = rollTurn(second, [], rng);
    expect(canFlip(third)).toBe(false);
    expect(() => flipSixes(third)).toThrow(RuleError);
  });

  it('braucht mindestens zwei Sechsen und die Erlaubnis im Regelwerk', () => {
    expect(canFlip(first(6, 5, 5))).toBe(false);
    expect(canFlip(rollTurn(createTurn(3, false), [], fixedDice(6, 6, 6)))).toBe(false);
  });
});
