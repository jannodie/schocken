import { createConfig, type Config } from './config.ts';
import { MAX_PLAYERS, MIN_PLAYERS, nextStage, type Stage } from './game.ts';
import { activePlayers } from './half.ts';
import { moveChips, type ChipMove, type Chips } from './round.ts';
import { RuleError, type HandKind, type PlayerId } from './types.ts';

/** Was am echten Tisch passiert ist. Mehr braucht die Chip-Rechnung nicht. */
export interface TallyRound {
  readonly winner: PlayerId;
  readonly loser: PlayerId;
  /** Hand des Gewinners. */
  readonly hand: HandKind;
  /** Zahl eines Schocks (2 bis 6), sonst null. */
  readonly schock: number | null;
  /** Würfe des Gewinners, nur fürs Protokoll; null: nicht notiert. */
  readonly throws: number | null;
}

/**
 * Mitgeschriebene Partie mit echten Würfeln. Gespeichert wird nur, was
 * eingetragen wurde. Den Stand rechnet `tallyState` daraus immer neu aus,
 * deshalb stimmt er auch nach einer Korrektur.
 */
export interface Tally {
  readonly config: Config;
  /** In Sitzreihenfolge. */
  readonly players: readonly PlayerId[];
  readonly starter: PlayerId;
  readonly rounds: readonly TallyRound[];
}

export interface TallyEntry {
  readonly stage: Stage;
  /** Nummer innerhalb der Halbzeit, ab 1. */
  readonly number: number;
  readonly round: TallyRound;
  readonly result: ChipMove & { readonly winner: PlayerId; readonly loser: PlayerId };
  /** Verlierer des Abschnitts, falls er mit dieser Runde endete. */
  readonly stageLoser: PlayerId | null;
}

export interface TallyState {
  readonly stage: Stage;
  /** Teilnehmer des Abschnitts. */
  readonly players: readonly PlayerId[];
  /** Wer in der nächsten Runde würfelt; nach Spielende niemand. */
  readonly active: readonly PlayerId[];
  readonly chips: Chips;
  readonly starter: PlayerId;
  readonly halfChipHolder: PlayerId | null;
  readonly loser: PlayerId | null;
  readonly log: readonly TallyEntry[];
}

export function startTally(players: readonly PlayerId[], starter: PlayerId, overrides: Partial<Config> = {}): Tally {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RuleError(`Erlaubt sind ${MIN_PLAYERS} bis ${MAX_PLAYERS} Spieler.`);
  }
  if (new Set(players).size !== players.length) throw new RuleError('Jeder Spieler darf nur einmal mitspielen.');
  if (!players.includes(starter)) throw new RuleError('Der Startspieler spielt nicht mit.');
  return { config: createConfig(overrides), players: [...players], starter, rounds: [] };
}

const fullPot = (players: readonly PlayerId[], config: Config): Chips => ({
  pot: config.chipCount, byPlayer: Object.fromEntries(players.map((id) => [id, 0])),
});

const HANDS: readonly HandKind[] = ['schock-aus', 'jule', 'schock', 'general', 'strasse', 'hausnummer'];

function checkRound({ winner, loser, hand, schock, throws }: TallyRound, state: TallyState, config: Config) {
  if (state.loser !== null) throw new RuleError('Das Spiel ist bereits beendet.');
  if (!state.active.includes(winner) || !state.active.includes(loser)) {
    throw new RuleError('Gewinner und Verlierer müssen in dieser Runde mitspielen.');
  }
  if (winner === loser) throw new RuleError('Gewinner und Verlierer können nicht dieselben sein.');
  if (!HANDS.includes(hand)) throw new RuleError('Diese Hand gibt es nicht.');
  if (hand === 'schock' ? !Number.isInteger(schock) || schock! < 2 || schock! > 6 : schock !== null) {
    throw new RuleError('Ein Schock braucht eine Zahl von 2 bis 6.');
  }
  if (throws !== null && (!Number.isInteger(throws) || throws < 1 || throws > config.maxThrows)) {
    throw new RuleError(`Erlaubt sind 1 bis ${config.maxThrows} Würfe.`);
  }
}

function applyRound(state: TallyState, round: TallyRound, { config, players }: Tally): TallyState {
  checkRound(round, state, config);
  const { winner, loser } = round;
  const { chips, move } = moveChips(winner, loser, { kind: round.hand, value: round.schock ?? 0 }, state.chips, config);
  const previous = state.log[state.log.length - 1];
  const entry: TallyEntry = {
    stage: state.stage,
    number: previous?.stage === state.stage ? previous.number + 1 : 1,
    round,
    result: { ...move, winner, loser },
    stageLoser: chips.byPlayer[loser] === config.chipCount ? loser : null,
  };
  const log = [...state.log, entry];
  if (entry.stageLoser === null) {
    return { ...state, chips, log, starter: loser, active: activePlayers(state.players, chips) };
  }
  const firstLoser = log.find((e) => e.stageLoser !== null)!.stageLoser!;
  const next = nextStage(state.stage, players, firstLoser, loser);
  if (next === null) return { ...state, chips, log, active: [], loser };
  return {
    ...state,
    log,
    stage: next.stage,
    players: next.players,
    active: next.players,
    chips: fullPot(next.players, config),
    starter: loser,
    halfChipHolder: config.halfChip ? firstLoser : null,
  };
}

/** Rechnet den Stand aus allen eingetragenen Runden aus. */
export function tallyState(tally: Tally): TallyState {
  const { players, starter, config } = tally;
  const start: TallyState = {
    stage: 'half-1', players, active: players, chips: fullPot(players, config), starter,
    halfChipHolder: null, loser: null, log: [],
  };
  return tally.rounds.reduce((state, round) => applyRound(state, round, tally), start);
}

export function addRound(tally: Tally, round: TallyRound): Tally {
  applyRound(tallyState(tally), round, tally);
  return { ...tally, rounds: [...tally.rounds, round] };
}

/**
 * Ändert eine eingetragene Runde; `null` streicht sie. Passt danach eine spätere
 * Runde nicht mehr (etwa weil jemand schon raus wäre), fallen sie und alle nach
 * ihr weg. `dropped` sagt, wie viele das sind.
 */
export function correctRound(tally: Tally, index: number, round: TallyRound | null): { tally: Tally; dropped: number } {
  if (!Number.isInteger(index) || index < 0 || index >= tally.rounds.length) throw new RuleError('Diese Runde gibt es nicht.');
  let kept: Tally = { ...tally, rounds: tally.rounds.slice(0, index) };
  if (round) kept = addRound(kept, round);
  const later = tally.rounds.slice(index + 1);
  for (const [i, next] of later.entries()) {
    try {
      kept = addRound(kept, next);
    } catch (error) {
      if (error instanceof RuleError) return { tally: kept, dropped: later.length - i };
      throw error;
    }
  }
  return { tally: kept, dropped: 0 };
}
