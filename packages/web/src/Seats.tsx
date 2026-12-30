import type { Chips, PlayerId, Round } from '@schocken/engine';
import { recognizeHand, tableDice } from '@schocken/engine';
import type { CSSProperties } from 'react';
import { Cup, DieFace, HalfChip } from './Dice.tsx';
import type { Session } from './session.ts';
import { handName, throwCount } from './text.ts';

interface Props {
  session: Session;
  /** Teilnehmer des Abschnitts in Sitzreihenfolge. */
  players: readonly PlayerId[];
  round: Round;
  chips: Chips;
  /** Stand vor der Runde, um neue Chips zu zeigen. */
  chipsBefore?: Chips | undefined;
  /** Spieler, deren Würfel aufgedeckt sind. */
  open: readonly PlayerId[];
  /** Spieler in der Tischmitte. Sein Platz am Rand bleibt so lange leer. */
  shown: PlayerId | null;
  loser?: PlayerId | undefined;
  winner?: PlayerId | undefined;
}

/** Wie viele Plätze links, oben und rechts am Tisch sind. */
export function layout(n: number) {
  const side = n <= 4 ? 1 : n <= 7 ? 2 : 3;
  return { side, top: n - 2 * side };
}

/** Feste Plätze im Uhrzeigersinn: links hoch, oben entlang, rechts hinunter. */
function place(i: number, n: number): CSSProperties {
  const { side, top } = layout(n);
  const column = (j: number) => `calc(var(--top) + (100% - var(--top)) * ${(j + 0.5) / side})`;
  if (i < side) return { left: 'calc(var(--seat) / 2)', top: column(side - 1 - i) };
  if (i < side + top) {
    return { left: `${((i - side + 0.5) / top) * 100}%`, top: 'calc(var(--seat-h) / 2)' };
  }
  return { left: 'calc(100% - var(--seat) / 2)', top: column(i - side - top) };
}

/** Auf welcher Seite des Tisches jemand sitzt. Wer genau oben in der Mitte sitzt, zählt zu links. */
export function seatSide(i: number, n: number): 'left' | 'right' {
  const { side, top } = layout(n);
  return i < side + top / 2 ? 'left' : 'right';
}

/** Alle Spieler am Tischrand: Becher, Würfel, Würfe und Chips. */
export function Seats({ session, players, round, chips, chipsBefore, open, shown, loser, winner }: Props) {
  return (
    <ul className="seats" aria-label="Spieler">
      {players.map((id, i) => {
        const index = round.order.indexOf(id);
        const turn = round.turns[index];
        const revealed = open.includes(id);
        const dice = tableDice(round, index, revealed);
        const hidden = dice.filter((d) => d === null).length;
        const count = chips.byPlayer[id] ?? 0;
        const gained = count - (chipsBefore?.byPlayer[id] ?? count);
        const classes = ['seat', id === shown && 'is-shown', !turn && 'is-out', id === loser && 'is-loser', id === winner && 'is-winner', session.game.halfChipHolder === id && 'has-half'];
        return (
          <li key={id} data-player={id} style={place(i, players.length)}
            className={classes.filter(Boolean).join(' ')} aria-current={id === shown || undefined}>
            {session.game.halfChipHolder === id && <HalfChip />}
            <span className="name" title={session.names[id]}>{session.names[id]}</span>
            <span className="seat-cup">
              {gained > 0
                ? <span className="gain">+{gained}</span>
                : turn && <Cup className={dice.length > 0 && hidden === 0 ? 'is-lying' : ''} />}
              <span key={count} className="chips" aria-label={`${count} Chips`}>{count}</span>
            </span>
            {turn ? (
              <>
                <span className="mini-dice">
                  {dice.map((d, j) => (d === null
                    ? <span key={j} className="mini-hidden" aria-hidden="true">?</span>
                    : <DieFace key={`${j}-${turn.throws}`} value={d} />))}
                  {hidden > 0 && <span className="sr">{hidden} verdeckt</span>}
                </span>
                <span className="throws" role="img" aria-label={throwCount(turn.throws)}>
                  {Array.from({ length: turn.maxThrows }, (_, j) => <i key={j} className={j < turn.throws ? 'is-used' : ''} />)}
                </span>
                {revealed && <span className="sr">{handName(recognizeHand(turn.dice!, turn.direct))}</span>}
              </>
            ) : <span className="under">raus</span>}
          </li>
        );
      })}
    </ul>
  );
}
