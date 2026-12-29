import { MAX_PLAYERS, MIN_PLAYERS } from '@schocken/engine';
import { useState, type FormEvent, type ReactNode } from 'react';

export interface PubSeat {
  /** Kennung eines Raummitglieds. Ohne sie ist es ein Gast, der nur einen Namen hat. */
  readonly member?: string | undefined;
  readonly name: string;
}

interface Props {
  initial: readonly PubSeat[];
  /** Wer aus dem Raum mitspielen kann. */
  members?: readonly { id: string; name: string }[];
  busy?: boolean;
  /** Fehler vom Server. */
  problem?: string;
  /** Zusätzliche Einstellungen unter den Namen. */
  children?: ReactNode;
  onStart: (seats: PubSeat[], starter: number) => void;
  onBack: () => void;
}

/** Wer sitzt am Tisch, und wer beginnt? */
export function PubSetup({ initial, members = [], busy = false, problem, children, onStart, onBack }: Props) {
  const [seats, setSeats] = useState(() => initial.map((seat, key) => ({ ...seat, key })));
  const [first, setFirst] = useState<number>();
  const [error, setError] = useState('');
  const missing = members.filter((m) => !seats.some((s) => s.member === m.id));
  const nameOf = (i: number) => seats[i]!.name.trim() || `Spieler ${i + 1}`;
  const add = (seat: PubSeat) => { setError(''); setSeats([...seats, { ...seat, key: Math.max(-1, ...seats.map((s) => s.key)) + 1 }]); };
  const starter = Math.max(0, seats.findIndex((s) => s.key === first));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const final = seats.map(({ member }, i) => ({ member, name: nameOf(i) }));
    if (new Set(final.map((s) => s.name.toLowerCase())).size !== final.length) return setError('Jeder Name darf nur einmal vorkommen.');
    onStart(final, starter);
  };

  return (
    <form className="page setup" onSubmit={submit}>
      <header className="setup-head">
        <div>
          <h1>Kneipe</h1>
          <p>Ihr würfelt mit echten Würfeln, die App zählt die Chips.</p>
        </div>
        <button type="button" className="quiet" onClick={onBack}>Zurück</button>
      </header>
      <section aria-labelledby="players-title">
        <div className="section-head">
          <h2 id="players-title">Am Tisch</h2>
          <span>{seats.length} von {MAX_PLAYERS}, in Sitzreihenfolge</span>
        </div>
        <ol className="name-list">
          {seats.map(({ key, member, name }, i) => (
            <li key={key}>
              {member
                ? <span className="fixed-name name">{name}</span>
                : <input value={name} maxLength={16} autoComplete="off" placeholder={`Spieler ${i + 1}`} aria-label={`Name von Spieler ${i + 1}`}
                    onChange={(e) => { setError(''); setSeats(seats.map((s) => (s.key === key ? { ...s, name: e.target.value } : s))); }} />}
              <button type="button" className="quiet remove" aria-label={`${nameOf(i)} entfernen`}
                onClick={() => { setError(''); setSeats(seats.filter((s) => s.key !== key)); }}>×</button>
            </li>
          ))}
        </ol>
        {seats.length < MAX_PLAYERS && (
          <div className="choices">
            {missing.map((m) => <button key={m.id} type="button" onClick={() => add({ member: m.id, name: m.name })}><span className="name">+ {m.name}</span></button>)}
            <button type="button" onClick={() => add({ name: '' })}>{members.length > 0 ? '+ Gast ohne Handy' : 'Spieler hinzufügen'}</button>
          </div>
        )}
      </section>
      {seats.length > 0 && (
        <div className="stack">
          <label htmlFor="starter">Wer beginnt?</label>
          <select id="starter" className="field" value={starter} onChange={(e) => setFirst(seats[Number(e.target.value)]!.key)}>
            {seats.map((s, i) => <option key={s.key} value={i}>{nameOf(i)}</option>)}
          </select>
        </div>
      )}
      {children}
      <div className="actions">
        <p className="error" role="alert">{error || problem}</p>
        <button className="primary" disabled={busy || seats.length < MIN_PLAYERS}>
          {seats.length < MIN_PLAYERS ? 'Es fehlt noch jemand' : 'Los geht’s'}
        </button>
      </div>
    </form>
  );
}
