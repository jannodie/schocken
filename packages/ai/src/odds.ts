import {
  compareHands, recognizeHand, type Dice, type Die, type DieIndex, type Hand,
} from '@schocken/engine';

/*
 * Rechnet alle Würfe exakt durch. Für die Wahrscheinlichkeiten zählt nur, welche
 * Augen beiseiteliegen, nicht an welcher Stelle. So bleiben 28 mögliche Becher
 * (welche Augen liegen fest, der Rest wird gewürfelt) und gut 300 Lagen übrig.
 */

const DICE: readonly Die[] = [1, 2, 3, 4, 5, 6];
const INDICES: readonly DieIndex[] = [0, 1, 2];
type Triple = readonly [boolean, boolean, boolean];

/** Ein weiterer Wurf: vorher evtl. umdrehen, `keep` beiseitelegen, Rest in den Becher. */
export interface RollOption {
  readonly flip: boolean;
  readonly keep: readonly DieIndex[];
  readonly cup: number;
}

interface Position {
  /** Index in HANDS. */
  readonly hand: number;
  readonly options: readonly RollOption[];
}

interface Cup {
  readonly results: readonly { readonly position: Position; readonly chance: number }[];
}

export const triples: Dice[] = DICE.flatMap((a) => DICE.flatMap((b) => DICE.map((c): Dice => [a, b, c])));

/** Alle Hände, die schlechteste zuerst. */
export const HANDS: readonly Hand[] = (() => {
  const all = new Map<string, Hand>();
  for (const dice of triples) {
    for (const direct of [true, false]) {
      const hand = recognizeHand(dice, direct);
      all.set(`${hand.kind} ${hand.value}`, hand);
    }
  }
  return [...all.values()].sort(compareHands);
})();
const handIndex = new Map(HANDS.map((hand, i) => [`${hand.kind} ${hand.value}`, i]));

export function handOf(dice: Dice, direct: boolean): number {
  const { kind, value } = recognizeHand(dice, direct);
  return handIndex.get(`${kind} ${value}`)!;
}

const keyOf = (aside: readonly number[]) => [...aside].sort().join('');
const cupIds = new Map<string, number>();
for (const aside of [[], ...DICE.map((d) => [d]), ...DICE.flatMap((a) => DICE.filter((b) => b >= a).map((b) => [a, b]))]) {
  cupIds.set(keyOf(aside), cupIds.size);
}

/** Alle Möglichkeiten, aus dieser Lage weiterzuwürfeln. */
export function rollOptions(
  dice: Dice, aside: readonly boolean[], mustReroll: DieIndex | null, mayFlip: boolean, flipped = false,
): RollOption[] {
  const options: RollOption[] = [];
  const free = INDICES.filter((i) => !aside[i] && i !== mustReroll);
  for (let mask = 0; mask < 1 << free.length; mask++) {
    const keep = free.filter((_, bit) => mask & (1 << bit));
    const kept = INDICES.filter((i) => aside[i] || keep.includes(i));
    if (kept.length < 3) options.push({ flip: flipped, keep, cup: cupIds.get(keyOf(kept.map((i) => dice[i])))! });
  }
  // Umdrehen wie in der Engine: Von den Sechsen dieses Wurfs werden alle bis auf eine zu Einsen.
  const sixes = INDICES.filter((i) => dice[i] === 6 && !aside[i]);
  const rest = sixes.at(-1);
  if (mayFlip && mustReroll === null && rest !== undefined && sixes.length >= 2) {
    const turned = (i: DieIndex) => sixes.includes(i) && i !== rest;
    const next = INDICES.map((i) => (turned(i) ? 1 : dice[i])) as unknown as Dice;
    options.push(...rollOptions(next, INDICES.map((i) => aside[i]! || turned(i)), rest, false, true));
  }
  return options;
}

function buildCups(mayFlip: boolean): readonly Cup[] {
  return [...cupIds.keys()].map((key) => {
    const aside = [...key].map(Number) as Die[];
    const flags = INDICES.map((i) => i < aside.length) as unknown as Triple;
    const seen = new Map<string, { position: Position; chance: number }>();
    const count = 6 ** (3 - aside.length);
    for (const rolled of triples.slice(0, count)) {
      const free = rolled.slice(aside.length);
      const id = keyOf(free);
      const known = seen.get(id);
      if (known) {
        known.chance += 1 / count;
      } else {
        const dice = [...aside, ...free] as unknown as Dice;
        const options = rollOptions(dice, flags, null, mayFlip);
        // Mehrere Wege in denselben Becher sind gleich gut.
        const distinct = [...new Map(options.map((o) => [o.cup, o])).values()];
        seen.set(id, { position: { hand: handOf(dice, aside.length === 0), options: distinct }, chance: 1 / count });
      }
    }
    return { results: [...seen.values()] };
  });
}
const cupCache = new Map<boolean, readonly Cup[]>();
function cupsFor(mayFlip: boolean): readonly Cup[] {
  let cups = cupCache.get(mayFlip);
  if (!cups) cupCache.set(mayFlip, (cups = buildCups(mayFlip)));
  return cups;
}

/** Wert einer Hand, die nach `throws` Würfen stehen bleibt. */
export type Worth = (hand: number, throws: number) => number;

/** Erwarteter Wert jedes Bechers, `result[t][cup]`: Dieser Becher ist der t-te Wurf. */
export function cupValues(worth: Worth, throws: number, maxThrows: number, mayFlip: boolean): number[][] {
  const cups = cupsFor(mayFlip);
  const values: number[][] = [];
  for (let t = maxThrows; t > throws; t--) {
    const later = values[t + 1];
    values[t] = cups.map(({ results }) => {
      let sum = 0;
      for (const { position, chance } of results) {
        let best = worth(position.hand, t);
        if (later) for (const { cup } of position.options) best = Math.max(best, later[cup]!);
        sum += chance * best;
      }
      return sum;
    });
  }
  return values;
}

/** Verteilung der Endergebnisse, `chances[scoreOf(hand, throws)]`. */
export type Spread = Float64Array;
/** Platz für bis zu 15 Würfe je Hand. Weniger Würfe schlagen dieselbe Hand mit mehr Würfen. */
const SLOTS = 16;
export const SCORES = HANDS.length * SLOTS;
export const scoreOf = (hand: number, throws: number) => hand * SLOTS + SLOTS - Math.min(throws, SLOTS);

export function certain(hand: number, throws: number): Spread {
  const spread = new Float64Array(SCORES);
  spread[scoreOf(hand, throws)] = 1;
  return spread;
}

/** Wie gut eine Hand für sich genommen ist: Chance, einen einzelnen offenen Wurf zu schlagen. */
const plain: readonly number[] = (() => {
  const beaten = HANDS.map(() => 0);
  for (const dice of triples) for (let i = handOf(dice, true) + 1; i < HANDS.length; i++) beaten[i]! += 1 / triples.length;
  return beaten;
})();

const spreadCache = new Map<string, Spread[][]>();
/** Endergebnisse eines Spielers, der einfach eine möglichst gute Hand sucht. */
function soloSpreads(maxThrows: number, mayFlip: boolean): Spread[][] {
  const key = `${maxThrows} ${mayFlip}`;
  let spreads = spreadCache.get(key);
  if (spreads) return spreads;
  const worth: Worth = (hand) => plain[hand]!;
  const values = cupValues(worth, 0, maxThrows, mayFlip);
  spreads = [];
  for (let t = maxThrows; t > 0; t--) {
    spreads[t] = cupsFor(mayFlip).map(({ results }) => {
      const spread = new Float64Array(SCORES);
      for (const { position, chance } of results) {
        const next = bestRoll(position.options, values[t + 1]);
        if (!next || next.value <= worth(position.hand, t)) {
          spread[scoreOf(position.hand, t)]! += chance;
        } else {
          spreads![t + 1]![next.option.cup]!.forEach((p, score) => { spread[score]! += chance * p; });
        }
      }
      return spread;
    });
  }
  spreadCache.set(key, spreads);
  return spreads;
}

export function bestRoll(options: readonly RollOption[], values: readonly number[] | undefined) {
  let best: { option: RollOption; value: number } | null = null;
  if (values) {
    for (const option of options) {
      const value = values[option.cup]!;
      if (!best || value > best.value) best = { option, value };
    }
  }
  return best;
}

/** Was am Ende bei einem Mitspieler liegen wird, soweit man es am Tisch wissen kann. */
export function rivalSpread(
  rival: { dice: readonly (Die | null)[]; aside: readonly boolean[]; throws: number; maxThrows: number; mustReroll: DieIndex | null; done: boolean },
  mayFlip: boolean, maxThrows = rival.maxThrows,
): Spread {
  const { dice, aside, throws } = rival;
  if (dice.includes(null) && !rival.done) {
    // War noch nicht dran: Alles ist möglich, und es folgen noch Würfe.
    return soloSpreads(maxThrows, mayFlip)[throws]![cupIds.get('')!]!;
  }
  if (dice.includes(null)) {
    // Verdeckt: Nur die beiseitegelegten Würfel sind bekannt.
    const cup = cupIds.get(keyOf(dice.filter((d) => d !== null)))!;
    const spread = new Float64Array(SCORES);
    for (const { position, chance } of cupsFor(mayFlip)[cup]!.results) spread[scoreOf(position.hand, throws)]! += chance;
    return spread;
  }
  const open = dice as Dice;
  const hand = handOf(open, !aside.some(Boolean));
  if (rival.done || throws >= maxThrows) return certain(hand, throws);
  const options = rollOptions(open, aside, rival.mustReroll, mayFlip);
  const next = bestRoll(options, cupValues((h) => plain[h]!, throws, maxThrows, mayFlip)[throws + 1])!;
  if (rival.mustReroll === null && plain[hand]! >= next.value) return certain(hand, throws);
  return soloSpreads(maxThrows, mayFlip)[throws + 1]![next.option.cup]!;
}
