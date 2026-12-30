import { chipValue, type ChipMove, type Config, type Hand, type HandKind, type PlayerId, type Stage } from '@schocken/engine';
import type { Recap, Session } from './session.ts';
import { hsMode } from './settings.ts';

export const STAGE_NAME: Record<Stage, string> = {
  'half-1': '1. Halbzeit',
  'half-2': '2. Halbzeit',
  final: 'Finale',
};

export const HAND_NAME: Record<HandKind, string> = {
  'schock-aus': 'Schock aus', jule: 'Jule', schock: 'Schock', general: 'General', strasse: 'Straße', hausnummer: 'Hausnummer',
};

export function handName(hand: Hand): string {
  switch (hand.kind) {
    case 'schock-aus': return 'Schock aus';
    case 'jule': return 'Jule';
    case 'schock': return `Schock ${hand.value}`;
    case 'general': return `General ${hand.value}`;
    case 'strasse': return `Straße ${hand.value - 2}-${hand.value - 1}-${hand.value}`;
    case 'hausnummer': return hand.value === 221 && hsMode() ? 'H****SOHN' : `Hausnummer ${hand.value}`;
  }
}

export const chipCount = (n: number) => `${n} ${n === 1 ? 'Chip' : 'Chips'}`;
export const throwCount = (n: number) => `${n} ${n === 1 ? 'Wurf' : 'Würfe'}`;

/** Was der Verlierer bekommt, wenn diese Hand gewinnt. */
export function handWorth(hand: Hand, config: Config, stage: Stage): string {
  if (hand.kind === 'schock-aus') return stage === 'final' ? 'entscheidet das Finale' : 'entscheidet die Halbzeit';
  return `${chipCount(chipValue(hand, config))} wert`;
}

/** Wohin die Chips gewandert sind. */
export function chipText(
  { result, stage }: { stage: Stage; result: ChipMove & { winner: PlayerId; loser: PlayerId } }, names: Session['names'],
): string {
  const winner = names[result.winner];
  const loser = names[result.loser];
  if (result.schockAus) {
    const what = stage === 'final' ? 'das Finale' : 'die Halbzeit';
    return `${winner} hat Schock aus. Damit verliert ${loser} sofort ${what}.`;
  }
  const sources = [
    result.fromPot > 0 && `${chipCount(result.fromPot)} aus der Mitte`,
    result.fromWinner > 0 && `${chipCount(result.fromWinner)} von ${winner}`,
  ].filter(Boolean);
  return `${loser} bekommt ${sources.join(' und ')}.`;
}

/** Überschrift, Zusatz und Knopf für das Rundenergebnis. */
export function recapText(session: Session, recap: Recap): { title: string; next: string | null; button: string } {
  const { names, game } = session;
  const name = (id: PlayerId | null | undefined) => (id ? (names[id] ?? id) : '');
  if (recap.stageLoser === null) {
    return { title: `${name(recap.result.loser)} verliert die Runde`, next: null, button: 'Nächste Runde' };
  }
  const loser = name(recap.stageLoser);
  if (game.loser !== null) {
    return {
      title: `${loser} verliert das Spiel`,
      next: recap.stage === 'half-2' ? 'Beide Halbzeiten verloren, deshalb gibt es kein Finale.' : null,
      button: 'Nochmal spielen',
    };
  }
  if (recap.stage === 'half-1') {
    return {
      title: `${loser} verliert die 1. Halbzeit`,
      next: `${loser} bekommt den Halbzeit-Chip und beginnt die 2. Halbzeit.`,
      button: '2. Halbzeit starten',
    };
  }
  return {
    title: `${loser} verliert die 2. Halbzeit`,
    next: `Im Finale spielt ${loser} gegen ${name(game.finished[0]?.loser)}. ${loser} beginnt.`,
    button: 'Finale starten',
  };
}
