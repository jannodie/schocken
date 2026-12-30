import {
  chipValue, currentTurn, PRESETS, recognizeHand, visibleDice, type Config, type Die, type Hand, type Stage,
} from '@schocken/engine';
import { useState, type RefObject } from 'react';
import { play } from './audio/audio.ts';
import { SoundControls } from './audio/SoundControls.tsx';
import { DieFace } from './Dice.tsx';
import { Rules } from './Rules.tsx';
import { applySize, loadSize, setHsMode, SIZES, useHsMode } from './settings.ts';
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
type View = 'menu' | 'hands' | 'rules' | 'quit';

export function Menu({ session, dialog, onQuit, onClose, quit = QUIT, start = 'menu' }: {
  session: Session | null; dialog: RefObject<HTMLDialogElement | null>; onQuit?: () => void; onClose?: () => void;
  /** Texte zum Abbrechen; online verlässt man nur den Tisch. */
  quit?: typeof QUIT;
  /** Unterseite, mit der sich das Menü öffnet. */
  start?: 'menu' | 'hands';
}) {
  const [view, setView] = useState<View>(start);
  const [size, setSize] = useState(loadSize);
  const hs = useHsMode();
  const { config, stage } = session?.game ?? { config: PRESETS.standard, stage: 'half-1' as const };
  const own = session && openHand(session);
  const close = () => dialog.current?.close();

  const head = (title: string, extra?: string) => (
    <header>
      <button className="quiet back" onClick={() => setView('menu')} aria-label="Zurück zum Menü">&lt;</button>
      <h2 id="menu-title">{title}</h2>
      {extra && <p>{extra}</p>}
    </header>
  );

  return (
    <dialog ref={dialog} className={view === 'quit' ? 'menu is-quitting' : 'menu'} aria-labelledby="menu-title" onClose={() => { setView(start); onClose?.(); }}>
      {view === 'quit' ? (
        <>
          <h2 id="menu-title">{quit.title}</h2>
          <p>{quit.text}</p>
          <button className="primary" onClick={close}>Weiterspielen</button>
          <button className="danger" onClick={onQuit}>{quit.confirm}</button>
        </>
      ) : view === 'hands' ? (
        <>
          {head('Hände', 'Chips')}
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
          <button className="primary" onClick={close}>{session ? 'Weiterspielen' : 'Schließen'}</button>
        </>
      ) : view === 'rules' ? (
        <>
          {head('Regeln')}
          <Rules />
          <button className="primary" onClick={close}>{session ? 'Weiterspielen' : 'Schließen'}</button>
        </>
      ) : (
        <>
          <h2 id="menu-title" className="menu-title">Menü</h2>
          <div className="menu-tiles">
            <button className="stay" onClick={() => setView('hands')}>
              <span className="mini-dice" aria-hidden="true"><DieFace value={1} /><DieFace value={1} /><DieFace value={1} /></span>
              Hände
            </button>
            <button className="flip" onClick={() => setView('rules')}>
              <RulesIcon />
              Regeln
            </button>
          </div>
          <div className="settings">
          <label className="size">
            <span>Größe<strong>{SIZES[size]}</strong></span>
            <input type="range" min="0" max={SIZES.length - 1} step="1" value={size} aria-valuetext={SIZES[size]}
              onChange={(e) => { const next = Number(e.target.value); setSize(next); applySize(next); play('tick'); }} />
            <span className="ticks" aria-hidden="true">{SIZES.map((name) => <small key={name}>{name}</small>)}</span>
          </label>
          <SoundControls />
          <label className="check">
            <span>HS-Modus<small>2-2-1 heißt dann „H****SOHN“</small></span>
            <input type="checkbox" checked={hs} onChange={(e) => setHsMode(e.target.checked)} />
          </label>
          </div>
          <div className="pair">
            <button className="primary" onClick={close}>{session ? 'Weiterspielen' : 'Schließen'}</button>
            {onQuit && <button className="quiet" onClick={() => setView('quit')}>{quit.label}</button>}
          </div>
        </>
      )}
    </dialog>
  );
}

/** Fragezeichen auf einem Blatt, in Pixeln: Ein Schriftzeichen saß je nach Größe schief. */
function RulesIcon() {
  return (
    <svg className="book" viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="var(--ivory)" d="M1 0h8v1h1v8H9v1H1V9H0V1h1z" />
      <path fill="var(--on-brass)" d="M3 2h4v1h1v2H7v1H6v1H4V5h1V4h1V3H4v1H3zM4 8h2v1H4z" />
    </svg>
  );
}
