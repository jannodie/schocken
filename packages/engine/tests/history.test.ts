import { describe, expect, it } from 'vitest';
import { createTurn, flipSixes, limitTurn, rollTurn, stayTurn, visibleDice } from '../src/index.ts';
import { fixedDice } from './helpers.ts';

const NONE = [false, false, false];

describe('Verlauf der Würfe', () => {
  it('hält jeden Wurf samt beiseitegelegter Würfel fest', () => {
    let turn = rollTurn(createTurn(3, true), [], fixedDice(1, 4, 5));
    turn = rollTurn(turn, [0], fixedDice(2, 1));
    turn = rollTurn(turn, [2], fixedDice(6));
    expect(turn.history).toEqual([
      { dice: [1, 4, 5], aside: NONE },
      { dice: [1, 2, 1], aside: [true, false, false] },
      { dice: [1, 6, 1], aside: [true, false, true] },
    ]);
  });

  it('zeigt nach dem Umdrehen weiter die gefallenen Sechsen', () => {
    const turn = flipSixes(rollTurn(createTurn(3, true), [], fixedDice(6, 6, 3)));
    expect(turn.history).toEqual([{ dice: [6, 6, 3], aside: NONE }]);
    expect(rollTurn(turn, [], fixedDice(5, 2)).history[1]).toEqual({ dice: [1, 5, 2], aside: [true, false, false] });
  });
});

describe('Was der Tisch sieht', () => {
  const first = rollTurn(createTurn(3, true), [], fixedDice(1, 4, 5));
  const second = rollTurn(first, [0], fixedDice(2, 3));

  it('zeigt den 1. und 2. Wurf offen', () => {
    expect(visibleDice(createTurn(3, true), false)).toEqual([]);
    expect(visibleDice(first, false)).toEqual([1, 4, 5]);
    expect(visibleDice(second, false)).toEqual([1, 2, 3]);
    expect(visibleDice(stayTurn(second), false)).toEqual([1, 2, 3]);
  });

  it('verdeckt vom 3. Wurf nur die Würfel unter dem Becher, bis aufgedeckt wird', () => {
    const third = rollTurn(second, [], fixedDice(6, 6));
    expect(visibleDice(third, false)).toEqual([1, null, null]);
    expect(visibleDice(third, true)).toEqual([1, 6, 6]);
  });

  it('verdeckt nach einem Wurfstop bei 2 den 2. Wurf der anderen, nicht den 1.', () => {
    const limited = limitTurn(first, 2);
    expect(visibleDice(limited, false)).toEqual([1, 4, 5]);
    expect(visibleDice(rollTurn(limited, [], fixedDice(2, 2, 2)), false)).toEqual([null, null, null]);
  });
});
