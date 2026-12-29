import {
  chipValue, currentTurn, PRESETS, recognizeHand, visibleDice, type Config, type Die, type Hand, type Stage,
} from '@schocken/engine';
import { useState, type RefObject } from 'react';
import { DieFace } from './Dice.tsx';
import type { Session } from './session.ts';

interface Rank {
  title: string;
  /** Beispielhand, an der auch der Chip-Wert hängt. */
  hand: Hand;
  dice: readonly [Die, Die, Die];
  note?: string;
}

/** Beste Hand zuerst. */
export const RANKS: readonly Rank[] = [
  { title: 'Schock aus', hand: { kind: 'schock-aus', value: 1 }, dice: [1, 1, 1] },
  { title: 'Jule', hand: { kind: 'jule', value: 7 }, dice: [1, 2, 4] },
  { title: 'Schock', hand: { kind: 'schock', value: 6 }, dice: [1, 1, 6], note: '6 bis 2' },
  { title: 'General', hand: { kind: 'general', value: 5 }, dice: [5, 5, 5], note: 'drei gleiche' },
  { title: 'Straße', hand: { kind: 'strasse', value: 5 }, dice: [3, 4, 5], note: 'drei in Folge' },
  { title: 'Hausnummer', hand: { kind: 'hausnummer', value: 653 }, dice: [6, 5, 3], note: 'alles andere' },
];

/** Hand des Spielers am Zug, solange sie offen liegt. */
export function openHand({ game, names, recap }: Session) {
  const { round } = game.half;
  if (recap || round.phase !== 'throws') return null;
  const turn = currentTurn(round);
  if (turn.mustReroll !== null || turn.dice === null || visibleDice(turn, false).includes(null)) return null;
  const hand = recognizeHand(turn.dice, turn.direct);
  // Wie man die Hand ansagt: Hausnummern von der höchsten Zahl abwärts, alles andere aufwärts.
  const dice = [...turn.dice].sort((a, b) => (hand.kind === 'hausnummer' ? b - a : a - b));
  return { name: names[round.order[round.current]!]!, hand, dice };
}

function worth(hand: Hand, config: Config, stage: Stage, isOwn: boolean): string {
  if (hand.kind === 'schock-aus') return stage === 'final' ? 'Finale' : 'Halbzeit';
  if (hand.kind === 'schock' && !isOwn) return '6 bis 2';
  return String(chipValue(hand, config));
}

const QUIT = {
  label: 'Spiel abbrechen', title: 'Spiel wirklich abbrechen?',
  text: 'Chips und Halbzeiten dieser Partie gehen verloren.', confirm: 'Ja, abbrechen',
};

/** Im Spiel mit `session`, im Hauptmenü ohne: Dann gibt es nichts abzubrechen. */
export function Menu({ session, dialog, onQuit, onClose, quit = QUIT }: {
  session: Session | null; dialog: RefObject<HTMLDialogElement | null>; onQuit?: () => void; onClose?: () => void;
  /** Texte zum Abbrechen; online verlässt man nur den Tisch. */
  quit?: typeof QUIT;
}) {
  const [quitting, setQuitting] = useState(false);
  const { config, stage } = session?.game ?? { config: PRESETS.standard, stage: 'half-1' as const };
  const own = session && openHand(session);
  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className={quitting ? 'menu is-quitting' : 'menu'} aria-labelledby="menu-title" onClose={() => { setQuitting(false); onClose?.(); }}>
      {quitting ? (
        <>
          <h2 id="menu-title">{quit.title}</h2>
          <p>{quit.text}</p>
          <button className="primary" onClick={close}>Weiterspielen</button>
          <button className="danger" onClick={onQuit}>{quit.confirm}</button>
        </>
      ) : (
        <>
          <header>
            <h2 id="menu-title">Rangfolge der Hände</h2>
            <p>Chips</p>
          </header>
          <ol className="ranks">
            {RANKS.map(({ title, hand, dice, note }) => {
              const isOwn = own?.hand.kind === hand.kind;
              const under = isOwn ? `Hand von ${own.name}` : note;
              return (
                <li key={title} className={isOwn ? 'is-own' : ''}>
                  <span className="mini-dice">{(isOwn ? own.dice : dice).map((d, i) => <DieFace key={i} value={d} />)}</span>
                  <span className="rank"><strong>{title}</strong>{under && <small>{under}</small>}</span>
                  <span className="chips">{worth(isOwn ? own.hand : hand, config, stage, isOwn)}</span>
                </li>
              );
            })}
          </ol>
          <p>Jule, General und Straße zählen nur, wenn alle drei Würfel aus demselben Wurf stammen.</p>
          <div className="pair">
            <button className="primary" onClick={close}>{session ? 'Weiterspielen' : 'Schließen'}</button>
            {onQuit && <button className="quiet" onClick={() => setQuitting(true)}>{quit.label}</button>}
          </div>
        </>
      )}
    </dialog>
  );
}
