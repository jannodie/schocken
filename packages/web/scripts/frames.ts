// Zeichnet die Pixel-Rahmen für Knöpfe, Tafeln und Plätze nach src/frames.css. Aufruf: npm run frames
// Jeder Rahmen ist ein kleines Bild, das CSS als border-image in neun Teile schneidet. Ecken, Rand,
// Glanz und Sockel folgen so derselben runden Treppe. Ein Bildpunkt ist auf dem Schirm --dot groß.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { png } from './png.ts';

type Color = readonly [h: number, s: number, l: number];
interface Frame {
  /** Radius der Ecke in Punkten. */
  r: number;
  /** Ränder von außen nach innen, je einen Punkt breit. */
  rings: readonly Color[];
  /** Ohne Fläche bleibt die Mitte durchsichtig. */
  face?: Color;
  light?: Color;
  shade?: Color;
  /** Höhe des Sockels unter dem Rahmen. */
  foot?: number;
  footColor?: Color;
  /** Eingedrückt: gleich groß, aber ohne Sockel. */
  down?: boolean;
}

/** So viele Punkte fehlen je Zeile an der Ecke eines Kreises mit Radius `r`. */
function cuts(r: number): number[] {
  return Array.from({ length: r }, (_, y) => {
    let x = 0;
    while (Math.hypot(x + 0.5 - r, y + 0.5 - r) > r) x++;
    return x;
  });
}

function rgb([h, s, l]: Color): number[] {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
}

function draw({ r, rings, face, light, shade, foot = 0, footColor, down }: Frame): string {
  const size = 2 * r + 1, height = size + foot;
  /** Liegt der Punkt in der Form, die um `inset` nach innen gerückt ist? */
  const inside = (x: number, y: number, inset: number) => {
    const n = size - 2 * inset, u = x - inset, v = y - inset;
    if (u < 0 || v < 0 || u >= n || v >= n) return false;
    const cut = cuts(r - inset)[Math.min(v, n - 1 - v)] ?? 0;
    return u >= cut && u < n - cut;
  };
  const at = (x: number, y: number): Color | undefined => {
    if (!inside(x, y, 0)) {
      if (footColor && !down) for (let k = 1; k <= foot; k++) if (inside(x, y - k, 0)) return footColor;
      return undefined;
    }
    const ring = rings.findIndex((_, i) => !inside(x, y, i + 1));
    if (ring >= 0) return rings[ring];
    if (!inside(x, y - 1, rings.length)) return light ?? face;
    if (!inside(x, y + 1, rings.length)) return shade ?? face;
    return face;
  };
  const raw = Buffer.alloc(height * (size * 4 + 1));
  for (let y = 0; y < height; y++) for (let x = 0; x < size; x++) {
    const color = at(x, y);
    if (color) raw.set([...rgb(color), 255], y * (size * 4 + 1) + 1 + x * 4);
  }
  return `url(data:image/png;base64,${png(size, height, 4, raw).toString('base64')})`;
}

/** Dieselbe Treppe als Ausschnitt, für einfarbige Flächen. */
function cutPath(r: number): string {
  const at = (n: number) => (n === 0 ? '0px' : `calc(${n} * var(--dot))`);
  const far = (n: number) => (n === 0 ? '100%' : `calc(100% - ${n} * var(--dot))`);
  const corner: [number, number][] = [];
  cuts(r).forEach((cut, y, all) => {
    if (y === 0 || cut !== all[y - 1]) corner.push([y === 0 ? cut : all[y - 1]!, y], [cut, y]);
  });
  const down = corner.slice(1), up = [...down].reverse();
  return `polygon(${[
    ...up.map(([x, y]) => `${at(x)} ${at(y)}`), ...down.map(([x, y]) => `${far(x)} ${at(y)}`),
    ...up.map(([x, y]) => `${far(x)} ${far(y)}`), ...down.map(([x, y]) => `${at(x)} ${far(y)}`),
  ].join(', ')})`;
}

const DROP: Color = [160, 60, 5], GOLD: Color = [42, 78, 62], WOOD: Color = [24, 50, 11];
const RED_SOFT: Color = [5, 85, 78], LINE: Color = [160, 20, 34], SURFACE: Color = [160, 33, 16], RAISED: Color = [160, 27, 23];
const frames: Record<string, Frame> = {};

const buttons: Record<string, [face: Color, light: Color, shade: Color, under: Color]> = {
  raised: [RAISED, [160, 22, 38], [160, 30, 18], [160, 45, 7]],
  off: [[160, 14, 20], [160, 14, 26], [160, 14, 17], [160, 30, 8]],
  gold: [GOLD, [46, 95, 82], [38, 70, 50], [30, 72, 24]],
  blue: [[208, 62, 42], [204, 75, 62], [210, 62, 34], [212, 66, 16]],
  red: [[5, 62, 45], [8, 80, 65], [3, 62, 37], [2, 66, 16]],
  green: [[135, 56, 36], [130, 55, 56], [138, 58, 29], [140, 62, 12]],
};
for (const [name, [face, light, shade, under]] of Object.entries(buttons)) {
  const button: Frame = { r: 6, rings: [under], face, light, shade, foot: 2, footColor: under };
  frames[name] = button;
  frames[`${name}-down`] = { ...button, light: shade, down: true };
}

const TINTS: Color[] = [
  [208, 75, 66], [5, 82, 70], [42, 85, 62], [140, 52, 60], [280, 60, 75], [25, 85, 64], [180, 58, 56], [330, 70, 74], [80, 55, 58], [230, 75, 76],
];
TINTS.forEach((tint, i) => {
  frames[`seat-${i + 1}`] = { r: 6, rings: [tint], face: [160, 36, 14], light: [160, 24, 30], shade: [160, 42, 9], foot: 2, footColor: [160, 60, 4] };
});
/* Ringe um einen Platz: zwei Punkte weiter außen, unten um den Sockel länger */
frames['ring-gold'] = { r: 8, rings: [GOLD] };
frames['ring-red'] = { r: 8, rings: [RED_SOFT] };
frames['mark'] = { r: 5, rings: [GOLD] };

frames['panel'] = { r: 10, rings: [[30, 72, 18], [44, 88, 70], [38, 70, 50], [30, 72, 18]], face: SURFACE, light: [160, 24, 32], shade: [160, 40, 11], foot: 3, footColor: DROP };
frames['table'] = { r: 18, rings: [WOOD, [32, 52, 52], [27, 46, 40], [24, 42, 31], WOOD], face: WOOD, foot: 4, footColor: [24, 55, 7] };
frames['plaque'] = { r: 6, rings: [[30, 72, 18], GOLD], face: SURFACE, light: [160, 24, 30], foot: 1, footColor: DROP };
frames['pot'] = { r: 4, rings: [WOOD], face: [160, 40, 9], light: [160, 34, 15], foot: 1, footColor: [24, 55, 7] };
frames['well'] = { r: 5, rings: [[160, 45, 6]], face: [160, 38, 11], light: [160, 42, 8] };
frames['check'] = { r: 4, rings: [[160, 20, 46]], face: [160, 41, 9], foot: 1, footColor: DROP };
frames['check-on'] = { r: 4, rings: [[30, 72, 24]], face: GOLD, light: [46, 95, 82], foot: 1, footColor: [30, 72, 18] };
frames['box'] = { r: 4, rings: [LINE], face: [160, 41, 11], foot: 1, footColor: DROP };
frames['box-gold'] = { r: 4, rings: [GOLD], face: [40, 45, 17], foot: 1, footColor: DROP };
frames['box-red'] = { r: 4, rings: [RED_SOFT], face: [5, 40, 17], foot: 1, footColor: DROP };

const css = [
  '/* Erzeugt von scripts/frames.ts, nicht von Hand ändern */',
  ':root {',
  ...Object.entries(frames).map(([name, frame]) => `  --f-${name}: ${draw(frame)};`),
  // Flächenfarben, liegen unter dem Rahmen und schließen feine Nähte zwischen seinen Teilen
  ...Object.entries(frames).flatMap(([name, { face }]) => (face && !name.endsWith('-down') ? [`  --c-${name}: rgb(${rgb(face).join(' ')});`] : [])),
  '}',
  // Hier und nicht in :root, damit --dot am Element selbst gilt
  '.tabletop::after { clip-path: ' + cutPath(13) + '; }',
  '.seat .name, .ranks .chips { clip-path: ' + cutPath(4) + '; }',
  '.mini-hidden { clip-path: ' + cutPath(3) + '; }',
  '',
].join('\n');
writeFileSync(fileURLToPath(new URL('../src/frames.css', import.meta.url)), css);
