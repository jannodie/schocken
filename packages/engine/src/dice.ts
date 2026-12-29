import type { Dice, Die, Rng } from './types.ts';

/** Reproduzierbarer Zufallsgenerator (mulberry32). Nicht kryptografisch sicher. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollDie(rng: Rng): Die {
  return (Math.floor(rng() * 6) + 1) as Die;
}

export function rollDice(rng: Rng): Dice {
  return [rollDie(rng), rollDie(rng), rollDie(rng)];
}
