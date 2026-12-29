/** Zahnrad aus Pixeln, wie die übrige Grafik selbst gezeichnet. */
const ROWS = [
  '....###....', '.##.###.##.', '.#########.', '..###.###..', '###.....###', '###.....###',
  '###.....###', '..###.###..', '.#########.', '.##.###.##.', '....###....',
];

export function Gear() {
  return (
    <svg className="gear-icon" viewBox="0 0 11 11" shapeRendering="crispEdges" aria-hidden="true">
      {ROWS.flatMap((row, y) => [...row].map((cell, x) => cell === '#' && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />))}
    </svg>
  );
}
