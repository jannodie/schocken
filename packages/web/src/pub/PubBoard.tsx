import { tallyState, type TallyEntry } from '@schocken/engine';
import type { Pub, PubChange } from '@schocken/session';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HalfChip } from '../Dice.tsx';
import { ChipRain } from '../Effects.tsx';
import { useNoMusic } from '../audio/audio.ts';
import { Menu } from '../Menu.tsx';
import { chipText, HAND_NAME, STAGE_NAME, throwCount } from '../text.ts';
import { PubEntry } from './PubEntry.tsx';

interface Props {
  pub: Pub;
  /** Trägt etwas ein; false, wenn es nicht geklappt hat. Ohne diese Funktion schaut man nur zu. */
  onChange?: ((change: PubChange) => Promise<boolean>) | undefined;
  /** Grund, falls das Eintragen gescheitert ist. */
  error?: string;
  notice?: string;
  /** Knopf nach dem Spielende. */
  end: { label: string; onClick: () => void };
  quit: { label: string; title: string; text: string; confirm: string };
  onQuit: () => void;
  onBack: () => void;
  children?: ReactNode;
}

/** Nur der Inhalt zählt: Die Datenbank sortiert die Felder anders als die Antwort auf den eigenen Eintrag. */
const roundsKey = ({ tally }: Pub) => tally.rounds.map((r) => [r.winner, r.loser, r.hand, r.schock, r.throws].join()).join(';');

/** Der Stand einer Kneipen-Partie: Chips, Halbzeiten und alle Runden. */
export function PubBoard({ pub, onChange, error = '', notice = '', end, quit, onQuit, onBack, children }: Props) {
  useNoMusic();
  const { names, tally } = pub;
  const state = tallyState(tally);
  const { config } = tally;
  const last = state.log.at(-1);
  const menu = useRef<HTMLDialogElement>(null);
  const entry = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<{ index: number | null; pub: Pub } | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (index: number | null) => { setEditing({ index, pub }); entry.current?.showModal(); };
  // Hat sich der Stand geändert, während das Fenster offen ist, war der Eintrag schon erfolgreich
  // (auch wenn im Funkloch die Antwort fehlt) oder ein anderes Gerät war schneller. Sonst zählte die Runde doppelt.
  const stale = editing !== null && roundsKey(editing.pub) !== roundsKey(pub);
  useEffect(() => { if (stale) entry.current?.close(); }, [stale]);
  const change = async (step: PubChange) => {
    if (busy) return;
    setBusy(true);
    const done = await onChange!(step);
    setBusy(false);
    if (done) entry.current?.close();
  };

  return (
    <main className="page pub">
      <header className="setup-head">
        <div>
          <h1>{STAGE_NAME[state.stage]}</h1>
          <p>{state.loser ? 'Spiel beendet' : `Runde ${last?.stage === state.stage ? last.number + 1 : 1}`}</p>
        </div>
        <span className="pub-links">
          <button className="quiet" onClick={onBack}>Zurück</button>
          <button className="quiet" onClick={() => menu.current?.showModal()}>Menü</button>
        </span>
      </header>
      {last?.stageLoser && <ChipRain key={state.log.length} />}

      <section className="pub-news" role="status">
        {last ? <Headline entry={last} pub={pub} over={state.loser !== null} /> : <p>{names[state.starter]} beginnt.</p>}
      </section>

      <ul className="board" aria-label="Stand">
        <li className="is-pot"><span className="name">In der Mitte</span><Bar count={state.chips.pot} of={config.chipCount} /><Count n={state.chips.pot} /></li>
        {tally.players.map((id) => {
          const count = state.chips.byPlayer[id];
          const out = count === undefined || (state.loser === null && !state.active.includes(id));
          const starts = state.loser === null && state.starter === id;
          return (
            <li key={id} data-player={names[id]} className={[out && 'is-out', id === state.loser && 'is-loser', starts && 'is-shown'].filter(Boolean).join(' ')}>
              <span className="who">
                {state.halfChipHolder === id && <HalfChip />}
                <span className="name">{names[id]}</span>
                {starts ? <small>beginnt</small> : out && <small>{count === undefined ? 'in Sicherheit' : 'raus'}</small>}
              </span>
              <Bar count={count ?? 0} of={config.chipCount} />
              <Count n={count ?? 0} />
            </li>
          );
        })}
      </ul>

      {state.log.length > 0 && (
        <section aria-labelledby="log-title">
          <div className="section-head"><h2 id="log-title">Runden</h2><span>{onChange ? 'Antippen zum Ändern' : 'neueste oben'}</span></div>
          <ol className="log" reversed>
            {state.log.map((e, i) => {
              const line = <LogLine entry={e} pub={pub} />;
              return <li key={i}>{onChange ? <button onClick={() => open(i)}>{line}</button> : <div>{line}</div>}</li>;
            }).reverse()}
          </ol>
        </section>
      )}
      {children}

      <div className="actions">
        {notice && <p className="error" role="alert">{notice}</p>}
        {state.loser
          ? <button className="primary" onClick={end.onClick}>{end.label}</button>
          : onChange && <button className="primary" onClick={() => open(null)}>Runde eintragen</button>}
      </div>

      <dialog ref={entry} className="menu entry" aria-labelledby="entry-title" onClose={() => setEditing(null)}>
        {editing && (
          <PubEntry pub={editing.pub} index={editing.index} busy={busy} error={error} onChange={(c) => void change(c)} onClose={() => entry.current?.close()} />
        )}
      </dialog>
      <Menu session={null} dialog={menu} quit={quit} onQuit={onQuit} />
    </main>
  );
}

const Count = ({ n }: { n: number }) => <span key={n} className="chips" aria-label={`${n} Chips`}>{n}</span>;
const Bar = ({ count, of }: { count: number; of: number }) => (
  <span className="chip-bar" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < count ? 'is-used' : ''} />)}</span>
);

function handText({ round }: TallyEntry) {
  return HAND_NAME[round.hand] + (round.schock ? ` ${round.schock}` : '');
}

function Headline({ entry, pub: { names }, over }: { entry: TallyEntry; pub: Pub; over: boolean }) {
  const loser = names[entry.result.loser];
  return (
    <>
      {entry.stageLoser && <h2>{over ? `${loser} verliert das Spiel` : `${loser} verliert die ${STAGE_NAME[entry.stage]}`}</h2>}
      <p>{!entry.result.schockAus && `${names[entry.result.winner]} gewinnt mit ${handText(entry)}. `}{chipText(entry, names)}</p>
    </>
  );
}

function LogLine({ entry, pub: { names } }: { entry: TallyEntry; pub: Pub }) {
  const { result, round, stage, number, stageLoser } = entry;
  return (
    <>
      <span className="log-text">
        <strong className="name">{names[result.winner]}: {handText(entry)}</strong>
        <small>{STAGE_NAME[stage]}, Runde {number}{round.throws && `, ${throwCount(round.throws)}`}</small>
      </span>
      <span className="log-text is-right">
        <strong className="name">{names[result.loser]}</strong>
        <small className="gain">{stageLoser ? (stage === 'final' ? 'verliert das Finale' : 'verliert die Halbzeit') : `+${result.fromPot + result.fromWinner}`}</small>
      </span>
    </>
  );
}
