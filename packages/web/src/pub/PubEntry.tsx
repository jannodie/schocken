import { correctRound, tallyState, type HandKind, type TallyRound } from '@schocken/engine';
import { changePub, type Pub, type PubChange } from '@schocken/session';
import { useState } from 'react';
import { chipText, HAND_NAME, STAGE_NAME } from '../text.ts';

const HANDS: readonly { hand: HandKind; schock: number | null }[] = [
  { hand: 'schock-aus', schock: null }, { hand: 'jule', schock: null },
  ...[6, 5, 4, 3, 2].map((schock) => ({ hand: 'schock' as const, schock })),
  { hand: 'general', schock: null }, { hand: 'strasse', schock: null }, { hand: 'hausnummer', schock: null },
];

interface Props {
  pub: Pub;
  /** Runde, die geändert wird; null für eine neue. */
  index: number | null;
  busy: boolean;
  error: string;
  onChange: (change: PubChange) => void;
  onClose: () => void;
}

/** Eine Runde eintragen oder ändern: wer gewinnt, womit, wer verliert. */
export function PubEntry({ pub, index, busy, error, onChange, onClose }: Props) {
  const { names, tally } = pub;
  const old = index === null ? null : tally.rounds[index]!;
  const [round, setRound] = useState<Partial<TallyRound>>(old ?? { throws: null });
  const [removing, setRemoving] = useState(false);
  const before = tallyState(index === null ? tally : { ...tally, rounds: tally.rounds.slice(0, index) });
  const { active } = before;

  const choose = (part: Partial<TallyRound>) => setRound((now) => {
    const next = { ...now, ...part };
    // Zu zweit steht der andere fest. Und niemand gewinnt und verliert zugleich.
    if (part.winner !== undefined && active.length === 2) next.loser = active.find((id) => id !== part.winner)!;
    else if (part.winner !== undefined && next.loser === part.winner) delete next.loser;
    else if (part.loser !== undefined && next.winner === part.loser) delete next.winner;
    return next;
  });
  const complete = round.winner !== undefined && round.loser !== undefined && round.hand !== undefined;
  const planned = removing ? null : (round as TallyRound);
  const dropped = index !== null && (removing || complete) ? correctRound(tally, index, planned).dropped : 0;
  const change: PubChange = { index, round: planned, dropped };
  const result = complete && !removing ? tallyState(changePub(pub, change).tally).log[index ?? tally.rounds.length] : undefined;
  const number = (before.log.at(-1)?.stage === before.stage ? before.log.at(-1)!.number : 0) + 1;

  const people = (field: 'winner' | 'loser') => active.map((id) => (
    <button key={id} type="button" aria-pressed={round[field] === id} onClick={() => choose({ [field]: id })}>
      <span className="name">{names[id]}</span>
    </button>
  ));
  const warning = dropped > 0 && (
    <p className="error">{dropped === 1 ? 'Eine spätere Runde passt' : `${dropped} spätere Runden passen`} dann nicht mehr und {dropped === 1 ? 'wird' : 'werden'} gestrichen.</p>
  );

  if (removing) {
    return (
      <>
        <h2 id="entry-title">Runde streichen?</h2>
        <p>Die App rechnet den Stand danach neu aus.</p>
        {warning}
        <p className="error" role="alert">{error}</p>
        <button className="danger" disabled={busy} onClick={() => onChange(change)}>Ja, streichen</button>
        <button onClick={() => setRemoving(false)}>Zurück</button>
      </>
    );
  }
  return (
    <>
      <header>
        <h2 id="entry-title">{index === null ? 'Runde eintragen' : 'Runde ändern'}</h2>
        <p>{STAGE_NAME[before.stage]}, Runde {number}</p>
      </header>
      <fieldset><legend>Wer gewinnt?</legend><div className="choices">{people('winner')}</div></fieldset>
      <fieldset>
        <legend>Womit?</legend>
        <div className="choices hands">
          {HANDS.map(({ hand, schock }) => (
            <button key={hand + schock} type="button" aria-pressed={round.hand === hand && round.schock === schock} onClick={() => choose({ hand, schock })}>
              {HAND_NAME[hand]}{schock && ` ${schock}`}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset><legend>Wer verliert?</legend><div className="choices">{people('loser')}</div></fieldset>
      <fieldset>
        <legend>Würfe des Gewinners <small>(muss nicht sein)</small></legend>
        <div className="choices">
          {Array.from({ length: tally.config.maxThrows }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'Wurf' : 'Würfe'}`} aria-pressed={round.throws === n} onClick={() => choose({ throws: round.throws === n ? null : n })}>{n}</button>
          ))}
        </div>
      </fieldset>
      <div className="entry-end">
        {result && <p role="status">{chipText(result, names)}</p>}
        {warning}
        <p className="error" role="alert">{error}</p>
        <div className="pair">
          {index !== null && <button className="quiet" onClick={() => setRemoving(true)}>Streichen</button>}
          <button className="quiet" onClick={onClose}>Abbrechen</button>
          <button className="primary" disabled={busy || !complete} onClick={() => onChange(change)}>{index === null ? 'Eintragen' : 'Ändern'}</button>
        </div>
      </div>
    </>
  );
}
