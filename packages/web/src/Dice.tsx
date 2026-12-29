import type { Die } from '@schocken/engine';

/** Augen im 3x3-Raster, Felder 0 bis 8. */
const PIPS: Record<Die, readonly number[]> = {
  1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

/** Gezeichnet auf 16x16 Pixeln. Die Farben kommen aus dem Skin (skins.css). */
export function DieFace({ value }: { value: Die }) {
  return (
    <svg className="die" viewBox="0 0 16 16" shapeRendering="crispEdges" role="img" aria-label={`Würfel ${value}`}>
      <path className="die-edge" d="M2 0h12v1h1v1h1v12h-1v1h-1v1H2v-1H1v-1H0V2h1V1h1z" />
      <path className="die-body" d="M2 1h12v1h1v11h-1v1H2v-1H1V2h1z" />
      <path className="die-light" d="M2 1h12v1H2v11H1V2h1z" />
      {PIPS[value].map((p) => (value === 1
        ? <path key={p} className="pip pip-one" d="M7 5h2v1h1v1h1v2h-1v1H9v1H7v-1H6V9H5V7h1V6h1z" />
        : <rect key={p} className="pip" x={3 + (p % 3) * 4} y={3 + Math.floor(p / 3) * 4} width="2" height="2" />))}
    </svg>
  );
}

/** Markiert, wer die 1. Halbzeit verloren hat. */
export function HalfChip() {
  return <span className="half-chip" title="Halbzeit-Chip"><span aria-hidden="true">HZ</span><span className="sr">Halbzeit-Chip</span></span>;
}

const CUP_ROWS = Array.from({ length: 16 }, (_, y) => {
  const half = 5 + Math.floor(y / 5);
  return { y: y + 2, x: 10 - half, width: half * 2, band: y === 2 || y === 3 || y === 12 || y === 13 };
});

/** Ohne `label` ist der Becher nur Schmuck. */
export function Cup({ label, className = '' }: { label?: string; className?: string }) {
  return (
    <svg className={`cup ${className}`} viewBox="0 0 20 20" shapeRendering="crispEdges" role={label ? 'img' : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>
      {CUP_ROWS.map(({ y, x, width, band }) => (
        <g key={y}>
          <rect className={band ? 'cup-band' : 'cup-body'} x={x} y={y} width={width} height="1" />
          <rect className="cup-light" x={x + 2} y={y} width="1" height="1" />
          <rect className="cup-shade" x={x + width - 2} y={y} width="2" height="1" />
        </g>
      ))}
    </svg>
  );
}

export function Coin() {
  return (
    <svg className="coin" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path className="coin-edge" d="M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1z" />
      <path className="coin-face" d="M2 1h4v1h1v4H6v1H2V6H1V2h1z" />
      <path className="coin-edge" d="M3 2h2v1H4v2h1v1H3z" />
    </svg>
  );
}
