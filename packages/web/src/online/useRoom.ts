import { playerToAct, tallyState } from '@schocken/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { OnlineApi, OnlineGame, PubGame, Room } from './api.ts';

/** Lebenszeichen an den Server. Nach 30 Sekunden ohne spielt er für einen weiter. */
const TOUCH_MS = 10_000;
/** Falls eine Echtzeit-Meldung verloren geht. */
const REFRESH_MS = 15_000;
/** So lange tut sich nichts, bevor wir den Server fragen, ob der Spieler am Zug noch da ist. */
const AWAY_MS = 30_000;
const NUDGE_MS = 5_000;

const newer = (a: Room['game'], b: Room['game']) => a !== null && a.id === b?.id && a.version > b.version;

/** Hält den Raum aktuell. `undefined`: lädt noch, `null`: kein Zutritt. */
export function useRoom(api: OnlineApi, id: string, user: string) {
  const [room, setRoom] = useState<Room | null>();
  const [offline, setOffline] = useState(false);
  const asked = useRef(0);
  const applied = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++asked.current;
    try {
      const next = await api.read<Room | null>('room_state', { p_room: id });
      setOffline(false);
      // Eine langsame ältere Antwort darf keine neuere überschreiben.
      if (request < applied.current) return;
      applied.current = request;
      setRoom((now) => (now && next && newer(now.game, next.game) ? { ...next, game: now.game } : next));
    } catch {
      setOffline(true);
    }
  }, [api, id]);

  useEffect(() => {
    void refresh();
    const stop = api.watch(id, () => void refresh());
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const touch = () => { api.read('touch', { p_room: id }).catch(() => {}); };
    touch();
    const alive = setInterval(touch, TOUCH_MS);
    const wake = () => { if (!document.hidden) { touch(); void refresh(); } };
    document.addEventListener('visibilitychange', wake);
    return () => {
      stop(); clearInterval(timer); clearInterval(alive);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [api, id, refresh]);

  /** Übernimmt die Antwort auf den eigenen Zug sofort, ohne auf die Echtzeit-Meldung zu warten. */
  const apply = useCallback((id: string, version: number, view: OnlineGame['view'] | PubGame['view']) => {
    setRoom((now) => {
      if (now?.game?.id !== id || version <= now.game.version) return now;
      const loser = 'tally' in view ? tallyState(view.tally).loser : view.game.loser;
      return { ...now, game: { ...now.game, version, view, status: loser === null ? 'running' : 'finished' } as NonNullable<Room['game']> };
    });
  }, []);

  // Wer abwesend ist, hält die anderen nicht auf. Ob das stimmt, prüft der Server.
  const game = room?.game;
  const away = useRef(new Set<string>());
  const waitingFor = game?.kind === 'dice' && game.status === 'running' ? playerToAct(game.view.game) : null;
  useEffect(() => {
    if (!game || waitingFor === null || waitingFor === user) return;
    let timer = setTimeout(async function nudge() {
      const { moved } = await api.play<{ moved: boolean }>({ type: 'nudge', game: game.id }).catch(() => ({ moved: false }));
      if (moved) away.current.add(waitingFor); else away.current.delete(waitingFor);
      timer = setTimeout(nudge, NUDGE_MS * 2);
    }, away.current.has(waitingFor) ? NUDGE_MS : AWAY_MS);
    return () => clearTimeout(timer);
  }, [api, user, waitingFor, game?.id, game?.version]);

  return { room, offline, refresh, apply };
}
