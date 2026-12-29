import type { Rng } from '@schocken/engine';
import { useEffect, useRef, useState } from 'react';
import type { Session } from './session.ts';

const KEY = 'schocken.session.v2';
/** Schutz vor Doppeltippen: Ein Wurf lässt sich nicht zurücknehmen. */
const LOCK_MS = 350;

export const deviceRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

function load(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    return session?.game?.half?.round && session.names && session.keep ? { ...session, bots: session.bots ?? {} } : null;
  } catch {
    return null;
  }
}

/** Hält die Partie und speichert sie, damit ein Neuladen sie nicht verliert. */
export function useSession() {
  const [session, setSession] = useState(load);
  const lockedUntil = useRef(0);

  useEffect(() => {
    try {
      if (session) localStorage.setItem(KEY, JSON.stringify(session));
      else localStorage.removeItem(KEY);
    } catch {
      // Ohne Speicher (z. B. privater Modus) läuft die Partie trotzdem weiter.
    }
  }, [session]);

  // `step` würfelt ggf. und darf nicht doppelt laufen, deshalb kein Updater in setSession.
  const update = (step: (current: Session | null) => Session | null) => {
    const now = performance.now();
    if (now < lockedUntil.current) return;
    lockedUntil.current = now + LOCK_MS;
    setSession(step(session));
  };
  // Auswählen darf schnell hintereinander gehen, deshalb ohne Sperre.
  const toggle = (step: (current: Session | null) => Session | null) => setSession(step);
  return { session, update, toggle };
}
