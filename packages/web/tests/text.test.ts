import { recognizeHand, type Die } from '@schocken/engine';
import { describe, expect, it } from 'vitest';
import { setHsMode } from '../src/settings.ts';
import { handName } from '../src/text.ts';

const name = (...dice: [Die, Die, Die]) => handName(recognizeHand(dice, true));

describe('HS-Modus', () => {
  it('benennt nur die Hausnummer 2-2-1 um', () => {
    setHsMode(true);
    expect(name(2, 1, 2)).toBe('H****SOHN');
    expect(name(3, 2, 2)).toBe('Hausnummer 322');
    expect(name(2, 2, 4)).toBe('Hausnummer 422');
    setHsMode(false);
    expect(name(1, 2, 2)).toBe('Hausnummer 221');
  });
});
