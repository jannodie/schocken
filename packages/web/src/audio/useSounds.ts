import { useEffect, useRef } from 'react';
import type { Session } from '../session.ts';
import { play } from './audio.ts';
import { resultCues, tableCues } from './cues.ts';

/** Vertont den Tisch. Nach dem Neuladen bleibt es still, nur Neues ist zu hören. */
export function useTableSounds(session: Session, popup: boolean, coins: boolean) {
  const last = useRef({ session, popup });
  useEffect(() => {
    const before = last.current;
    last.current = { session, popup };
    if (before.session !== session) for (const { name, wait } of tableCues(before.session, session)) play(name, wait);
    if (popup && !before.popup) for (const { name, wait } of resultCues(session, coins)) play(name, wait);
  });
}
