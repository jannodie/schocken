import { chipValue, type Action, type Dice, type Hand } from '@schocken/engine';
import {
  bestRoll, cupValues, handOf, HANDS, rivalSpread, rollOptions, SCORES, scoreOf, type Worth,
} from './odds.ts';
import type { TableView } from './view.ts';

/** Zusätzliches Gewicht, wenn eine Runde die ganze Halbzeit entscheidet. */
const HALF_LOST = 6;
/** So viel ist es wert, seine letzten Chips loszuwerden und damit sicher zu sein. */
const SAFE = 3;

/**
 * Was eine Endhand in Chips wert ist: gewinnen verschiebt Chips zu anderen,
 * letzter werden kostet welche, alles dazwischen ändert nichts.
 */
function worthAgainst(view: TableView, maxThrows?: number): Worth {
  const { config, pot, chips, rivals } = view;
  const players = rivals.length + 1;
  const richest = Math.max(...rivals.map((r) => r.chips));
  const winnerPays = pot === 0 || config.gapRule === 'fill-up';

  const gain = (hand: Hand) => {
    if (hand.kind === 'schock-aus') return chips + config.chipCount / (players - 1);
    const value = chipValue(hand, config);
    const fromPot = Math.min(value, pot);
    const given = winnerPays ? Math.min(value - fromPot, chips) : 0;
    const safe = given > 0 && given === chips && pot === fromPot ? SAFE : 0;
    return given + (fromPot + given) / (players - 1) + safe;
  };
  const cost = (hand: Hand) => {
    if (hand.kind === 'schock-aus') return config.chipCount - chips + HALF_LOST;
    const value = chipValue(hand, config);
    const fromPot = Math.min(value, pot);
    const taken = fromPot + (winnerPays ? Math.min(value - fromPot, richest) : 0);
    return taken + (chips + taken >= config.chipCount ? HALF_LOST : 0);
  };

  const last = new Float64Array(SCORES).fill(1);
  const first = new Float64Array(SCORES).fill(1);
  const allBelow = new Float64Array(SCORES).fill(1);
  for (const rival of rivals) {
    const spread = rivalSpread(rival, config.allowFlipSixes, maxThrows ?? rival.maxThrows);
    let below = 0;
    for (let score = 0; score < SCORES; score++) {
      const same = spread[score]!;
      // Bei völligem Gleichstand gewinnt, wer zuerst aufdeckt.
      last[score]! *= Math.max(0, 1 - below - (rival.before ? 0 : same));
      first[score]! *= below + (rival.before ? 0 : same);
      below += same;
      allBelow[score]! *= below;
    }
  }
  // Was der Sieger einem im Schnitt aufdrückt.
  let averageCost = 0;
  for (let score = 0; score < SCORES; score++) {
    const chance = allBelow[score]! - (score > 0 ? allBelow[score - 1]! : 0);
    if (chance > 0) averageCost += chance * cost(HANDS[Math.floor(score / (SCORES / HANDS.length))]!);
  }
  const gains = HANDS.map(gain);
  return (hand, throws) => {
    const score = scoreOf(hand, throws);
    return first[score]! * gains[hand]! - last[score]! * averageCost;
  };
}

/** Wählt den Zug mit dem höchsten erwarteten Wert. */
export function expertAction(view: TableView): Action {
  const { turn, config } = view;
  const { throws, maxThrows } = turn;
  const dice = turn.dice as Dice;
  const stay = worthAgainst(view);
  // Der Startspieler kann nach jedem weiteren Wurf wieder den Wurfstop setzen.
  const starter = config.starterLock && view.rivals.every((r) => !r.before);
  const stops = new Map<number, Worth>();
  if (starter) for (let t = throws; t < maxThrows; t++) stops.set(t, worthAgainst(view, t));
  const worth: Worth = (hand, t) => Math.max(stay(hand, t), stops.get(t)?.(hand, t) ?? -Infinity);

  const options = rollOptions(dice, turn.aside, turn.mustReroll, view.canFlip);
  const roll = bestRoll(options, cupValues(worth, throws, maxThrows, config.allowFlipSixes)[throws + 1]);
  const hand = handOf(dice, turn.direct);
  if (view.canStay && (!roll || worth(hand, throws) >= roll.value)) {
    const stop = view.canStop ? (stops.get(throws)?.(hand, throws) ?? -Infinity) : -Infinity;
    return { type: stop > stay(hand, throws) ? 'stop' : 'stay' };
  }
  return roll!.option.flip ? { type: 'flip' } : { type: 'roll', keep: roll!.option.keep };
}
