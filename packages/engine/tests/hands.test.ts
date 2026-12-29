import { describe, expect, it } from 'vitest';
import {
  chipValue, compareHands, createConfig, rankHands, recognizeHand, type Dice, type Hand,
} from '../src/index.ts';
import { hands, shown } from './helpers.ts';

describe('Hand-Erkennung', () => {
  it.each<[Dice, Hand]>([
    [[1, 1, 1], hands.schockAus],
    [[1, 2, 4], hands.jule],
    [[4, 1, 2], hands.jule],
    [[1, 1, 6], hands.schock(6)],
    [[5, 1, 1], hands.schock(5)],
    [[1, 1, 2], hands.schock(2)],
    [[2, 2, 2], hands.general(2)],
    [[3, 3, 3], hands.general(3)],
    [[6, 6, 6], hands.general(6)],
    [[1, 2, 3], hands.strasse(3)],
    [[4, 3, 2], hands.strasse(4)],
    [[3, 4, 5], hands.strasse(5)],
    [[6, 4, 5], hands.strasse(6)],
    [[2, 2, 1], hands.haus(221)],
    [[3, 6, 5], hands.haus(653)],
    [[5, 6, 1], hands.haus(651)],
    [[6, 1, 2], hands.haus(621)],
  ])('direkt geworfen: %j', (dice, hand) => {
    expect(recognizeHand(dice, true)).toEqual(hand);
  });

  it.each<[string, Dice, Hand]>([
    ['Straße', [1, 2, 3], hands.haus(321)],
    ['Jule', [1, 2, 4], hands.haus(421)],
    ['General', [3, 3, 3], hands.haus(333)],
  ])('%s zählt zusammengewürfelt nur als Hausnummer', (_name, dice, hand) => {
    expect(recognizeHand(dice, false)).toEqual(hand);
  });

  it('Schock und Schock aus dürfen zusammengewürfelt werden', () => {
    expect(recognizeHand([1, 1, 5], false)).toEqual(hands.schock(5));
    expect(recognizeHand([1, 1, 1], false)).toEqual(hands.schockAus);
  });

  it('verteilt alle 216 direkten Würfe richtig', () => {
    const count: Record<string, number> = {};
    const faces = [1, 2, 3, 4, 5, 6] as const;
    for (const a of faces) for (const b of faces) for (const c of faces) {
      const { kind } = recognizeHand([a, b, c], true);
      count[kind] = (count[kind] ?? 0) + 1;
    }
    expect(count).toEqual({
      'schock-aus': 1, jule: 6, schock: 15, general: 5, strasse: 24, hausnummer: 165,
    });
  });
});

describe('Rangfolge und Chipwerte', () => {
  it('ordnet die Hände von oben nach unten', () => {
    const order = [
      hands.schockAus, hands.jule,
      ...[6, 5, 4, 3, 2].map(hands.schock),
      hands.general(6), hands.general(2),
      hands.strasse(6), hands.strasse(3),
      hands.haus(665), hands.haus(653), hands.haus(221),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(compareHands(order[i - 1]!, order[i]!)).toBeGreaterThan(0);
    }
  });

  it.each<[Hand, number]>([
    [hands.schockAus, 13], [hands.jule, 7], [hands.schock(6), 6], [hands.schock(2), 2],
    [hands.general(6), 3], [hands.strasse(4), 2], [hands.haus(653), 1],
  ])('%j ist die richtige Zahl Chips wert', (hand, chips) => {
    expect(chipValue(hand, createConfig())).toBe(chips);
  });
});

describe('Gleichstand', () => {
  const winner = (...revealed: Parameters<typeof rankHands>[0]) => rankHands(revealed)[0]!.player;

  it('gleiche Hand: weniger Würfe gewinnt, auch bei späterem Aufdecken', () => {
    expect(winner(shown('A', hands.schock(4), 3), shown('B', hands.schock(4), 2))).toBe('B');
  });

  it('gleich viele Würfe: wer zuerst aufgedeckt hat, gewinnt', () => {
    expect(winner(shown('B', hands.schock(4), 2), shown('A', hands.schock(4), 2))).toBe('B');
  });

  it('gilt ebenso für gleiche Hausnummern', () => {
    expect(winner(shown('A', hands.haus(653), 2), shown('B', hands.haus(653), 1))).toBe('B');
    expect(winner(shown('A', hands.haus(653), 1), shown('B', hands.haus(653), 1))).toBe('A');
  });

  it('die höhere Hand schlägt weniger Würfe', () => {
    expect(winner(shown('A', hands.schock(4), 1), shown('B', hands.schock(5), 3))).toBe('B');
  });
});
