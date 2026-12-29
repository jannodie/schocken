import { compareHands, recognizeHand, type Action, type Dice, type DieIndex, type Rng } from '@schocken/engine';
import type { TableView } from './view.ts';

const INDICES: readonly DieIndex[] = [0, 1, 2];

/** Spielt nach den Faustregeln, die man am Tisch lernt. */
export function habitAction(view: TableView): Action {
  const { turn, rivals } = view;
  if (view.canFlip) return { type: 'flip' };
  const dice = turn.dice as Dice;
  const hand = recognizeHand(dice, turn.direct);
  const strong = hand.kind === 'schock' ? hand.value >= 4 : hand.kind !== 'hausnummer';
  if (view.canStay && strong) return { type: 'stay' };

  // Vor dem letzten Wurf reicht es, wenn schon jemand offen schlechter liegt.
  const beatsSomeone = rivals.some((r) => r.done && r.dice.length === 3 && !r.dice.includes(null)
    && compareHands(hand, recognizeHand(r.dice as Dice, !r.aside.some(Boolean))) > 0);
  if (view.canStay && beatsSomeone && turn.throws + 1 === turn.maxThrows) return { type: 'stay' };

  // Einsen bleiben immer liegen. Liegt damit alles fest, gibt es nichts mehr zu würfeln.
  const keep = INDICES.filter((i) => dice[i] === 1 && !turn.aside[i]);
  if (INDICES.every((i) => turn.aside[i] || keep.includes(i))) return { type: 'stay' };
  return { type: 'roll', keep };
}

/** Spielt mal nach Gefühl, lässt zu früh stehen und legt wahllos Würfel beiseite. */
export function beginnerAction(view: TableView, rng: Rng): Action {
  const { turn } = view;
  const { kind } = recognizeHand(turn.dice as Dice, turn.direct);
  // Schock aus und Jule erkennt auch ein Anfänger.
  if (view.canStay && (kind === 'schock-aus' || kind === 'jule')) return { type: 'stay' };
  if (rng() < 0.4) return habitAction(view);
  // Als Startspieler nicht aus Laune: Stehenlassen wäre der Wurfstop für alle.
  if (view.canStay && !view.canStop && rng() < 0.4) return { type: 'stay' };
  const free = INDICES.filter((i) => !turn.aside[i] && i !== turn.mustReroll);
  const keep = free.filter(() => rng() < 0.4);
  if (turn.mustReroll === null && keep.length === free.length) keep.pop();
  return { type: 'roll', keep };
}
