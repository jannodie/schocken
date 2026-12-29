import type { Die } from '@schocken/engine';

/** Augen im 3x3-Raster, Felder 0 bis 8. */
const PIPS: Record<Die, readonly number[]> = {
  1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

export function DieFace({ value }: { value: Die }) {
  return (
    <svg className="die" viewBox="0 0 60 60" role="img"
      aria-label={`Würfel ${value}`}>
      <rect className="die-body" x="2" y="2" width="56" height="56" rx="12" />
      {PIPS[value].map((p) => (
        <circle key={p} className={value === 1 ? 'pip pip-one' : 'pip'}
          cx={15 + (p % 3) * 15} cy={15 + Math.floor(p / 3) * 15} r={value === 1 ? 8 : 5} />
      ))}
    </svg>
  );
}

/** Markiert, wer die 1. Halbzeit verloren hat. */
export function HalfChip() {
  return <span className="half-chip" title="Halbzeit-Chip"><span aria-hidden="true">HZ</span><span className="sr">Halbzeit-Chip</span></span>;
}

/** Ohne `label` ist der Becher nur Schmuck. */
export function Cup({ label, className = '' }: { label?: string; className?: string }) {
  return (
    <svg className={`cup ${className}`} viewBox="0 0 120 120" role={label ? 'img' : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>
      <path className="cup-body" d="M34 12h52l14 90a6 6 0 0 1-6 7H26a6 6 0 0 1-6-7z" />
      <path className="cup-band" d="M31 32h58l1.8 11H29.2zM22.500 88h75l1.700 11H20.800z" />
    </svg>
  );
}
