import type { CSSProperties } from 'react';
import { Cup } from './Dice.tsx';

/** Dauer des Overlays. Muss zu den Zeiten in styles.css passen (.stop-call). */
export const STOP_MS = 2200;
const WORD = [...'WURFSTOP'];
const SPARKS = 18;

/** Großer Auftritt, wenn der Startspieler die Würfe begrenzt. Tippen überspringt ihn. */
export function StopCall({ name, throws, onSkip }: { name: string; throws: number; onSkip: () => void }) {
  return (
    <div className="stop-call" onClick={onSkip}>
      <p className="sr" role="alert">Wurfstop von {name}. {stopRule(throws)}</p>
      <div className="stop-show" aria-hidden="true">
        <div className="stop-burst">
          <span className="stop-wave" />
          {Array.from({ length: SPARKS }, (_, i) => (
            <i key={i} className={i % 3 === 0 ? 'is-chip' : ''}
              style={{ '--angle': `${(360 / SPARKS) * i + (i % 2) * 7}deg`, '--far': `${34 + (i * 17) % 23}vmax` } as CSSProperties} />
          ))}
        </div>
        <Cup className="stop-cup" />
        <p className="stop-name">{name}</p>
        <div className="stop-band">
          <p>{WORD.map((letter, i) => <span key={i} style={{ '--i': i } as CSSProperties}>{letter}</span>)}</p>
        </div>
        <p className="stop-rule">{stopRule(throws)}</p>
      </div>
    </div>
  );
}

const stopRule = (throws: number) => `Für alle ist nach ${throws === 1 ? '1 Wurf' : `${throws} Würfen`} Schluss.`;
