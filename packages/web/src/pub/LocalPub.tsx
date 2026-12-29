import { PRESETS, tallyState } from '@schocken/engine';
import { changePub, openPub, type Pub } from '@schocken/session';
import { useEffect, useState } from 'react';
import { PresetChoice, type PresetId } from '../Setup.tsx';
import { PubBoard } from './PubBoard.tsx';
import { PubSetup } from './PubSetup.tsx';

const KEY = 'schocken.pub.v1';

function load(): Pub | null {
  try {
    const pub = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pub | null;
    if (!pub?.names) return null;
    // Rechnet einmal alles nach. Ein kaputter Stand scheitert hier und nicht erst am Tisch.
    tallyState(pub.tally);
    return pub;
  } catch {
    return null;
  }
}

export const pubRunning = () => { const pub = load(); return pub !== null && tallyState(pub.tally).loser === null; };

/** Kneipe auf nur einem Gerät: Einer trägt ein, gespeichert wird hier. */
export function LocalPub({ onShare, onBack }: { onShare?: (() => void) | undefined; onBack: () => void }) {
  const [pub, setPub] = useState(load);
  const [setup, setSetup] = useState(() => pub === null);
  const [preset, setPreset] = useState<PresetId>(() => (pub?.tally.config.gapRule === 'fill-up' ? 'auffuellen' : 'standard'));
  useEffect(() => {
    try {
      if (pub) localStorage.setItem(KEY, JSON.stringify(pub));
    } catch {
      // Ohne Speicher gilt der Stand, bis die Seite geschlossen wird.
    }
  }, [pub]);

  if (setup || !pub) {
    return (
      <PubSetup initial={pub ? Object.values(pub.names).map((name) => ({ name })) : [{ name: '' }, { name: '' }, { name: '' }]} onBack={onBack}
        onStart={(seats, starter) => {
          setPub(openPub(seats.map(({ name }, i) => ({ id: `p${i + 1}`, name })), `p${starter + 1}`, PRESETS[preset]));
          setSetup(false);
        }}>
        <PresetChoice value={preset} onChange={setPreset} />
        {onShare && <button type="button" onClick={onShare}>Stand auf allen Handys zeigen</button>}
      </PubSetup>
    );
  }
  return (
    <PubBoard pub={pub} onBack={onBack} end={{ label: 'Neue Partie', onClick: () => setSetup(true) }}
      onChange={async (change) => { setPub(changePub(pub, change)); return true; }}
      quit={{ label: 'Partie abbrechen', title: 'Partie wirklich abbrechen?', text: 'Alle eingetragenen Runden gehen verloren.', confirm: 'Ja, abbrechen' }}
      onQuit={() => { localStorage.removeItem(KEY); setPub(null); onBack(); }} />
  );
}
