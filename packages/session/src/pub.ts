import {
  addRound, correctRound, RuleError, startTally,
  type Config, type PlayerId, type Tally, type TallyRound,
} from '@schocken/engine';

/** Kneipen-Partie: echte Würfel, die App schreibt nur mit. */
export interface Pub {
  readonly names: Readonly<Record<PlayerId, string>>;
  readonly tally: Tally;
}

/** Ein Eintrag ins Protokoll. */
export interface PubChange {
  /** Runde, die geändert wird; null trägt eine neue ein. */
  readonly index: number | null;
  /** null streicht die Runde. */
  readonly round: TallyRound | null;
  /** So viele spätere Runden fallen dabei weg. Muss stimmen, damit nichts unbemerkt verschwindet. */
  readonly dropped: number;
}

export function openPub(
  seats: readonly { readonly id: PlayerId; readonly name: string }[], starter: PlayerId, config: Partial<Config>,
): Pub {
  return {
    names: Object.fromEntries(seats.map(({ id, name }) => [id, name])),
    tally: startTally(seats.map(({ id }) => id), starter, config),
  };
}

export function changePub(pub: Pub, { index, round, dropped }: PubChange): Pub {
  if (index === null) {
    if (round === null) throw new RuleError('Diese Runde gibt es nicht.');
    return { ...pub, tally: addRound(pub.tally, round) };
  }
  const result = correctRound(pub.tally, index, round);
  if (result.dropped !== dropped) throw new RuleError('Spätere Runden passen nicht mehr dazu. Prüf die Änderung noch einmal.');
  return { ...pub, tally: result.tally };
}
