import { recognizeHand } from '@schocken/engine';
import type { Session } from '../session.ts';
import { handSound, type SoundName } from './sounds.ts';

export interface Cue { readonly name: SoundName; readonly wait: number }

/**
 * Was zu hören ist, wenn der Tisch von `before` zu `after` wechselt. Die Zeiten passen zu den Bewegungen
 * in styles.css (shake, lift, tumble). Ein verdeckter Wurf klingt immer gleich, egal was unter dem Becher liegt.
 */
export function tableCues(before: Session, after: Session): Cue[] {
  if (before.game === after.game) {
    const change = after.keep.length - before.keep.length;
    return change === 0 || before.recap !== after.recap ? [] : [{ name: change > 0 ? 'pick' : 'drop', wait: 0 }];
  }
  const { event } = after;
  const round = after.recap?.round ?? after.game.half.round;
  if (!event) {
    const flipped = after.game.half.round.turns.some((turn, i) => turn.mustReroll !== null && before.game.half.round.turns[i]?.mustReroll === null);
    return [{ name: flipped ? 'flip' : 'stay', wait: 0 }];
  }
  if (event.type === 'stopped') return [{ name: 'stop', wait: 0 }];

  const turn = round.turns[round.order.indexOf(event.player)];
  if (!turn?.dice) return [];
  const cues: Cue[] = [];
  const loose = turn.aside.filter((aside) => !aside).length;
  const land = event.type === 'rolled' ? 720 : 440;
  if (event.type === 'rolled') {
    cues.push({ name: 'shake', wait: 0 });
    if (turn.aside.some((aside, i) => aside && !before.game.half.round.turns[round.order.indexOf(event.player)]?.aside[i])) cues.push({ name: 'slide', wait: 40 });
    if (turn.covered) return [...cues, { name: 'slam', wait: 440 }];
  }
  cues.push({ name: 'lift', wait: event.type === 'rolled' ? 390 : 20 });
  for (let i = 0; i < loose; i++) cues.push({ name: 'die', wait: land + i * 55 });
  const sting = handSound(recognizeHand(turn.dice, turn.direct).kind);
  if (sting) cues.push({ name: sting, wait: land + 260 });
  return cues;
}

/** Klänge zum Ergebnis-Popup: der Verlierer, seine Chips und das Ende eines Abschnitts. */
export function resultCues({ recap, game }: Session, coins: boolean): Cue[] {
  if (!recap) return [];
  const { loser } = recap.result;
  const gained = Math.max(0, (recap.chips.byPlayer[loser] ?? 0) - (recap.chipsBefore.byPlayer[loser] ?? 0));
  const cues: Cue[] = [{ name: game.loser ? 'finale' : recap.stageLoser ? 'bell' : 'lose', wait: 450 }];
  for (let i = 0; i < gained; i++) cues.push({ name: 'chip', wait: 980 + i * 90 });
  if (coins) cues.push({ name: 'coin', wait: 2400 });
  return cues;
}
