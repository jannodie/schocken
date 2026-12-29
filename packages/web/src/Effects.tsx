import type { Hand } from '@schocken/engine';
import type { CSSProperties } from 'react';

/** Je besser die Hand, desto mehr fliegt. Eine Hausnummer bleibt still. */
const SPARKS: Record<Hand['kind'], number> = { 'schock-aus': 36, jule: 24, schock: 16, general: 14, strasse: 10, hausnummer: 0 };

/** Pixel, die unter einer guten Hand hervorspritzen. */
export function HandBurst({ hand }: { hand: Hand }) {
  const count = SPARKS[hand.kind];
  if (count === 0) return null;
  return (
    <div className="hand-burst" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{ '--angle': `${(360 / count) * i + (i % 3) * 9}deg`, '--far': `${70 + (i * 37) % 80}px`, '--c': i % 4 } as CSSProperties} />
      ))}
    </div>
  );
}

/** Hüpfende Buchstaben. Vorleseprogramme bekommen das ganze Wort. */
export function JumpText({ children }: { children: string }) {
  return (
    <>
      <span className="sr">{children}</span>
      <span className="jump" aria-hidden="true">
        {[...children].map((letter, i) => <i key={i} style={{ '--i': i } as CSSProperties}>{letter}</i>)}
      </span>
    </>
  );
}

const RAIN = 26;
/** Chipregen, wenn eine Halbzeit oder das Spiel entschieden ist. */
export function ChipRain() {
  return (
    <div className="chip-rain" aria-hidden="true">
      {Array.from({ length: RAIN }, (_, i) => (
        <span key={i} className="chips" style={{ '--x': `${(i * 41) % 100}vw`, '--wait': `${(i * 83) % 900}ms`, '--spin': `${i % 2 ? 1 : -1}turn` } as CSSProperties} />
      ))}
    </div>
  );
}
