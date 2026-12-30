import { chooseAction, type Level } from '@schocken/ai';
import {
  canStop, createGame, play, playerToAct, playRound,
  type Action, type Chips, type Config, type DieIndex, type Game, type PlayerId, type Rng, type Round,
  type RoundResult, type Stage,
} from '@schocken/engine';

/** Ergebnis der letzten Runde. Die Engine ist da schon in der nächsten. */
export interface Recap {
  readonly stage: Stage;
  readonly round: Round;
  readonly result: RoundResult;
  readonly chips: Chips;
  readonly chipsBefore: Chips;
  /** Verlierer des Abschnitts, falls er mit dieser Runde endete. */
  readonly stageLoser: PlayerId | null;
}

export type TableEvent = 'rolled' | 'revealed' | 'stopped';

/** Eine Partie an einem Gerät: Spielstand plus das, was gerade gezeigt wird. */
export interface Session {
  readonly names: Readonly<Record<PlayerId, string>>;
  /** Vom Computer gespielte Plätze mit ihrer Stufe. Wer fehlt, ist ein Mensch. */
  readonly bots: Readonly<Record<PlayerId, Level>>;
  readonly game: Game;
  readonly screen: 'opening' | 'table';
  /** Würfel, die der Spieler am Zug beiseitelegen will. Der ganze Tisch sieht die Auswahl. */
  readonly keep: readonly DieIndex[];
  /** Was gerade passiert ist, für die Bewegung am Tisch. */
  readonly event: { readonly player: PlayerId; readonly type: TableEvent } | null;
  readonly recap: Recap | null;
}

export interface Seat {
  readonly id: PlayerId;
  readonly name: string;
  /** Stufe des Computers; ohne Angabe spielt ein Mensch. */
  readonly level?: Level | null;
}

/** Startet eine Partie. `seats` steht in Sitzreihenfolge. */
export function openSession(seats: readonly Seat[], config: Partial<Config>, rng: Rng): Session {
  return {
    names: Object.fromEntries(seats.map(({ id, name }) => [id, name])),
    bots: Object.fromEntries(seats.flatMap(({ id, level }) => (level ? [[id, level]] : []))),
    game: createGame(seats.map(({ id }) => id), rng, config),
    screen: 'opening',
    keep: [],
    event: null,
    recap: null,
  };
}

/** Partie an einem Gerät. `levels` steht in der Reihenfolge der Namen; null ist ein Mensch. */
export function newSession(
  names: readonly string[], config: Partial<Config>, rng: Rng, levels: readonly (Level | null)[] = [],
): Session {
  return openSession(names.map((name, i) => ({ id: `p${i + 1}`, name, level: levels[i] ?? null })), config, rng);
}

export function leaveOpening(session: Session): Session {
  return { ...session, screen: 'table' };
}

/** Wählt einen Würfel zum Beiseitelegen aus oder wieder ab. Fest wird es erst mit dem nächsten Wurf. */
export function toggleKeep(session: Session, die: DieIndex): Session {
  const { keep } = session;
  return { ...session, event: null, keep: keep.includes(die) ? keep.filter((k) => k !== die) : [...keep, die] };
}

export function closeRecap(session: Session): Session {
  return { ...session, event: null, recap: null };
}

const EVENT_OF: Partial<Record<Action['type'], TableEvent>> = {
  'roll-all': 'rolled', roll: 'rolled', reveal: 'revealed',
};

/** Führt die Aktion des Spielers am Zug aus. */
export function act(session: Session, action: Action, rng: Rng): Session {
  const before = session.game;
  const player = playerToAct(before);
  if (player === null) return session;
  const game = play(before, player, action, rng);
  // Lässt der Startspieler früher stehen, ist das der Wurfstop mit eigenem Auftritt.
  const type = action.type === 'stay' && canStop(before.half.round, before.config) ? 'stopped' : EVENT_OF[action.type];
  const next: Session = { ...session, game, keep: [], event: type ? { player, type } : null };

  const stageEnded = game.finished.length > before.finished.length;
  const half = stageEnded ? game.finished[game.finished.length - 1]! : game.half;
  const result = half.results[half.results.length - 1];
  if (result && half.results.length > before.half.results.length) {
    return {
      ...next,
      recap: {
        stage: before.stage,
        // Stehenlassen und Aufdecken würfeln nicht: So lässt sich die fertige Runde nachbilden.
        // Ein Wurf beendet nie eine Runde, sein Becher bleibt ja erst einmal zu.
        round: action.type === 'stay' || action.type === 'reveal'
          ? playRound(before.half.round, action, before.config, rng)
          : before.half.round,
        result,
        chips: half.chips,
        chipsBefore: before.half.chips,
        stageLoser: half.loser,
      },
    };
  }
  return next;
}

/** Ist gerade der Computer am Zug? */
export function botToAct(session: Session): boolean {
  const player = playerToAct(session.game);
  return session.recap === null && player !== null && player in session.bots;
}

/**
 * Nächster Schritt des Computers. Was er beiseitelegt, wählt er zuerst sichtbar
 * aus und würfelt erst im Schritt danach, damit der Tisch folgen kann.
 */
export function botStep(session: Session, rng: Rng): Session {
  const player = playerToAct(session.game);
  if (player === null || !botToAct(session)) return session;
  if (session.keep.length > 0) return act(session, { type: 'roll', keep: session.keep }, rng);
  const action = chooseAction(session.game, session.bots[player]!, rng);
  return action.type === 'roll' && action.keep?.length
    ? { ...session, event: null, keep: action.keep }
    : act(session, action, rng);
}

export * from './pub.ts';
