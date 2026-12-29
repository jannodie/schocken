import type { Action, DieIndex } from '@schocken/engine';
import { useEffect, useRef, useState } from 'react';
import { Menu } from '../Menu.tsx';
import { Opening } from '../Opening.tsx';
import { closeRecap, leaveOpening, toggleKeep } from '../session.ts';
import { Table } from '../Table.tsx';
import { changeWallet, earn, rewardFor } from '../wallet.ts';
import type { OnlineApi, OnlineGame } from './api.ts';

interface Props {
  api: OnlineApi;
  user: string;
  game: OnlineGame;
  offline: boolean;
  onMoved: (game: string, version: number, view: OnlineGame['view']) => void;
  onRefresh: () => void;
  /** Zurück in den Raum, nachdem die Partie vorbei ist. */
  onDone: () => void;
  onLeave: () => void;
}

export function OnlineTable({ api, user, game, offline, onMoved, onRefresh, onDone, onLeave }: Props) {
  const [shown, setShown] = useState(() => ({
    version: game.version, session: game.version > 0 ? leaveOpening(game.view) : game.view,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const menu = useRef<HTMLDialogElement>(null);
  const { session } = shown;

  // Das Rundenergebnis bleibt stehen, bis man es selbst schließt, auch wenn andere schon weiterspielen.
  const reading = session.recap !== null;
  useEffect(() => {
    if (game.version > shown.version && !reading) {
      setShown({ version: game.version, session: leaveOpening(game.view) });
      setError('');
    }
  }, [game, shown.version, reading]);

  const reward = rewardFor(session, user);
  useEffect(() => {
    if (reward) changeWallet((w) => earn(w, game.id, reward.coins));
  }, [session.game.loser]);

  const change = (step: (s: typeof session) => typeof session) => setShown((s) => ({ ...s, session: step(s.session) }));

  const send = async (action: Action) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { version, view } = await api.play<{ version: number; view: OnlineGame['view'] }>({
        type: 'act', game: game.id, version: shown.version, action,
      });
      onMoved(game.id, version, view);
    } catch (e) {
      setError((e as Error).message);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  if (session.screen === 'opening') return <Opening session={session} onContinue={() => change(leaveOpening)} />;
  return (
    <>
      <Table session={session} viewer={user} busy={busy} reward={reward} endLabel="Zurück in den Raum"
        notice={offline ? 'Keine Verbindung. Wir versuchen es weiter.' : error}
        onAct={(action) => void send(action)}
        onToggle={(die: DieIndex) => change((s) => toggleKeep(s, die))}
        onCloseRecap={() => (session.game.loser ? onDone() : change(closeRecap))}
        onMenu={() => menu.current?.showModal()} />
      <Menu session={session} dialog={menu} onQuit={onLeave} quit={{
        label: 'Tisch verlassen', title: 'Tisch wirklich verlassen?',
        text: 'Nach 30 Sekunden spielt der Computer für dich weiter. Du kannst jederzeit zurückkommen.', confirm: 'Ja, verlassen',
      }} />
    </>
  );
}
