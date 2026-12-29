import type { Pub, PubChange } from '@schocken/session';
import { useState, type ReactNode } from 'react';
import { PubBoard } from '../pub/PubBoard.tsx';
import type { OnlineApi, PubGame } from './api.ts';

interface Props {
  api: OnlineApi;
  game: PubGame;
  /** Trägt dieses Gerät ein? */
  leads: boolean;
  offline: boolean;
  onMoved: (game: string, version: number, view: Pub) => void;
  onRefresh: () => Promise<void>;
  onDone: () => void;
  onLeave: () => void;
  children?: ReactNode;
}

/** Kneipe im Raum: Alle sehen den Stand, die Leitung trägt ein. */
export function PubRoom({ api, game, leads, offline, onMoved, onRefresh, onDone, onLeave, children }: Props) {
  const [error, setError] = useState('');
  const [quitError, setQuitError] = useState('');
  const change = async (step: PubChange) => {
    setError('');
    try {
      const { version, view } = await api.play<{ version: number; view: Pub }>({ type: 'pub-round', game: game.id, version: game.version, change: step });
      onMoved(game.id, version, view);
      return true;
    } catch (e) {
      setError((e as Error).message);
      void onRefresh();
      return false;
    }
  };
  const cancel = async () => {
    try {
      await api.play({ type: 'pub-cancel', game: game.id, version: game.version });
      onDone();
    } catch (e) {
      setQuitError((e as Error).message);
    }
    await onRefresh();
  };
  const cancels = leads && game.status === 'running';
  return (
    <PubBoard pub={game.view} error={error} onChange={leads ? change : undefined} onBack={onLeave}
      notice={offline ? 'Keine Verbindung. Wir versuchen es weiter.' : quitError}
      end={{ label: 'Zurück in den Raum', onClick: onDone }}
      quit={cancels
        ? { label: 'Partie abbrechen', title: 'Partie wirklich abbrechen?', text: 'Sie endet für alle im Raum und zählt nicht für die Tabelle.', confirm: 'Ja, abbrechen' }
        : { label: 'Tisch verlassen', title: 'Tisch verlassen?', text: 'Die Partie läuft weiter. Du kannst jederzeit zurückkommen.', confirm: 'Ja, verlassen' }}
      onQuit={() => (cancels ? void cancel() : onLeave())}>
      {!leads && game.status === 'running' && <p>Wer den Raum leitet, trägt die Runden ein. Der Stand kommt von selbst.</p>}
      {children}
    </PubBoard>
  );
}
