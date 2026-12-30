/** Zahnrad aus Pixeln, von Hand gesetzt: acht Zähne, offene Nabe, Licht von oben. */
const COG = [
  '......XXXX......',
  '......XXXX......',
  '..XX..XXXX..XX..',
  '..XXXXXXXXXXXX..',
  '...XXXXXXXXXX...',
  '...XXXX..XXXX...',
  'XXXXXX....XXXXXX',
  'XXXXX......XXXXX',
  'XXXXX......XXXXX',
  'XXXXXX....XXXXXX',
  '...XXXX..XXXX...',
  '...XXXXXXXXXX...',
  '..XXXXXXXXXXXX..',
  '..XX..XXXX..XX..',
  '......XXXX......',
  '......XXXX......',
];

const solid = (x: number, y: number) => COG[y]?.[x] === 'X';

const PIXELS = COG.flatMap((row, y) => [...row].flatMap((_, x) => (solid(x, y)
  ? [{ x, y, tone: !solid(x, y - 1) ? 'light' : !solid(x, y + 1) ? 'shade' : 'face' }]
  : [])));

export function Gear() {
  return (
    <svg className="gear-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      {PIXELS.map(({ x, y, tone }) => <rect key={`${x} ${y}`} className={`gear-${tone}`} x={x} y={y} width="1" height="1" />)}
    </svg>
  );
}
